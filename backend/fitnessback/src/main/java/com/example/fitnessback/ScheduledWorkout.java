package com.example.fitnessback;

import jakarta.persistence.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.LocalDate;
import java.time.DayOfWeek;
import java.util.Set;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.springframework.http.HttpStatus.*;

@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"series_id", "original_date"}))
public class ScheduledWorkout {
    @Id
    @GeneratedValue
    private Long id;
    private String owner;
    public String name;
    public LocalDate scheduledDate;
    @Column(name = "series_id")
    public Long seriesId;
    @Column(name = "original_date")
    public LocalDate originalDate;
    public Boolean skipped;

    @ElementCollection(fetch = FetchType.EAGER)
    @OrderColumn(name = "set_index")
    public List<Workout.ExerciseSet> sets = new ArrayList<>();

    public Long getId() {
        return id;
    }

    protected ScheduledWorkout() {}

    ScheduledWorkout(WeeklyRoutine series, LocalDate date) {
        owner = series.owner;
        seriesId = series.id;
        originalDate = scheduledDate = date;
        name = series.name;
        sets.addAll(series.sets);
    }

    ScheduledWorkout(String username, Routine routine, LocalDate date) {
        owner = username;
        name = routine.name;
        scheduledDate = date;
        sets.addAll(routine.sets);
    }
}

interface ScheduleRepository extends JpaRepository<ScheduledWorkout, Long> {
    void deleteByOwner(String owner);
    boolean existsBySeriesIdAndOriginalDate(long seriesId, LocalDate originalDate);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<ScheduledWorkout> findBySeriesIdAndOriginalDateGreaterThanEqualOrderById(long seriesId, LocalDate from);
    List<ScheduledWorkout> findByOwnerAndScheduledDateBetweenOrderByScheduledDateAscIdAsc(
        String owner, LocalDate start, LocalDate end);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ScheduledWorkout> findByIdAndOwner(long id, String owner);

    default ScheduledWorkout pending(long id, String owner, WorkoutRepository workouts) {
        var plan = findByIdAndOwner(id, owner).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        if (Boolean.TRUE.equals(plan.skipped) || workouts.existsBySchedule_Id(id))
            throw new ResponseStatusException(CONFLICT);
        return plan;
    }
}

@RestController
@RequestMapping("/api/schedule")
class ScheduleController {
    private final ScheduleRepository schedule;
    private final RoutineRepository routines;
    private final WorkoutRepository workouts;

    private final WeeklyRepository weekly;

    ScheduleController(ScheduleRepository schedule, RoutineRepository routines, WorkoutRepository workouts,
                       WeeklyRepository weekly) {
        this.weekly = weekly;
        this.schedule = schedule;
        this.routines = routines;
        this.workouts = workouts;
    }

    record Entry(@NotNull Long routineId, @NotNull LocalDate date) {}
    record Repeat(@NotNull Long routineId, @NotNull LocalDate date,
                  @NotEmpty Set<@NotNull DayOfWeek> days) {}
    record Move(@NotNull LocalDate date, @Size(max = 100) String name,
                @Size(min = 1, max = 500) List<Workout.@Valid @NotNull ExerciseSet> sets) {}
    record Skip(@NotNull Boolean skipped) {}

    @GetMapping
    @Transactional
    List<ScheduledWorkout> week(Principal user, @RequestParam LocalDate start) {
        var series = weekly.findByOwnerAndStartsOnLessThanEqualAndEndsOnGreaterThanEqualOrderById(
            user.getName(), start.plusDays(6), start);
        // The original date stays reserved after an occurrence moves or is skipped.
        for (var rule : series) {
            for (int i = 0; i < 7; i++) {
                var day = start.plusDays(i);
                if (rule.includes(day) && !schedule.existsBySeriesIdAndOriginalDate(rule.id, day)) {
                    schedule.save(new ScheduledWorkout(rule, day));
                }
            }
        }
        return schedule.findByOwnerAndScheduledDateBetweenOrderByScheduledDateAscIdAsc(
            user.getName(), start, start.plusDays(6));
    }

    @PostMapping("/weekly")
    @Transactional
    @ResponseStatus(CREATED)
    void repeat(Principal user, @Valid @RequestBody Repeat entry) {
        var routine = routines.findByIdAndOwner(entry.routineId(), user.getName())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        weekly.save(new WeeklyRoutine(user.getName(), routine, entry.date(), entry.days()));
    }

    @PutMapping("/{id}/skip")
    @Transactional
    @ResponseStatus(NO_CONTENT)
    void skip(Principal user, @PathVariable long id, @Valid @RequestBody Skip input) {
        var plan = schedule.findByIdAndOwner(id, user.getName())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        if (workouts.existsBySchedule_Id(id)) throw new ResponseStatusException(CONFLICT);
        plan.skipped = input.skipped();
    }

    @DeleteMapping("/weekly/{seriesId}")
    @Transactional
    @ResponseStatus(NO_CONTENT)
    void stop(Principal user, @PathVariable long seriesId, @RequestParam LocalDate from) {
        var rule = weekly.findByIdAndOwner(seriesId, user.getName())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        if (from.isAfter(rule.endsOn)) return;
        rule.endsOn = from.minusDays(1);
        for (var plan : schedule.findBySeriesIdAndOriginalDateGreaterThanEqualOrderById(seriesId, from)) {
            if (!workouts.existsBySchedule_Id(plan.getId()) && !Boolean.TRUE.equals(plan.skipped)) {
                schedule.delete(plan);
            }
        }
    }

    @PostMapping
    @Transactional
    @ResponseStatus(CREATED)
    ScheduledWorkout add(Principal user, @Valid @RequestBody Entry entry) {
        var routine = routines.findByIdAndOwner(entry.routineId(), user.getName())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        return schedule.save(new ScheduledWorkout(user.getName(), routine, entry.date()));
    }

    @PutMapping("/{id}")
    @Transactional
    ScheduledWorkout move(Principal user, @PathVariable long id, @Valid @RequestBody Move move) {
        var plan = schedule.pending(id, user.getName(), workouts);
        plan.scheduledDate = move.date();
        if (move.name() != null) {
            if (move.name().isBlank()) throw new ResponseStatusException(BAD_REQUEST);
            plan.name = move.name();
        }
        if (move.sets() != null) {
            plan.sets.clear();
            plan.sets.addAll(move.sets());
        }
        return plan;
    }

    @DeleteMapping("/{id}")
    @Transactional
    @ResponseStatus(NO_CONTENT)
    void remove(Principal user, @PathVariable long id) {
        var plan = schedule.pending(id, user.getName(), workouts);
        if (plan.seriesId == null) schedule.delete(plan);
        else plan.skipped = true;
    }
}
