package com.example.fitnessback;

import jakarta.validation.Valid;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.List;

import static org.springframework.http.HttpStatus.*;

interface WorkoutRepository extends JpaRepository<Workout, Long> {
    void deleteByOwner(String owner);
    boolean existsBySchedule_Id(long scheduleId);
    java.util.Optional<Workout> findByIdAndOwner(long id, String owner);
    List<Workout> findAllByOwnerOrderByDateDescIdDesc(String owner);
}

@RestController
@RequestMapping("/api/workouts")
class WorkoutController {
    private final WorkoutRepository workouts;

    private final ScheduleRepository schedule;

    WorkoutController(WorkoutRepository workouts, ScheduleRepository schedule) {
        this.schedule = schedule;
        this.workouts = workouts;
    }

    private String username() {
        return org.springframework.security.core.context.SecurityContextHolder.getContext()
            .getAuthentication().getName();
    }

    @GetMapping
    List<Workout> list() {
        return workouts.findAllByOwnerOrderByDateDescIdDesc(username());
    }

    @GetMapping("/{id}")
    Workout get(@PathVariable long id) {
        return workouts.findByIdAndOwner(id, username()).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    @PostMapping
    @Transactional
    ResponseEntity<Workout> create(@Valid @RequestBody Workout input,
                                   @RequestParam(required = false) Long scheduleId) {
        Workout workout = new Workout();
        if (scheduleId != null) {
            workout.schedule = schedule.pending(scheduleId, username(), workouts);
        }
        replaceFields(workout, input);
        return ResponseEntity.created(URI.create("/api/workouts/" + workout.getId())).body(workout);
    }

    @PutMapping("/{id}")
    @Transactional
    Workout update(@PathVariable long id, @Valid @RequestBody Workout input) {
        return replaceFields(get(id), input);
    }

    private Workout replaceFields(Workout workout, Workout input) {
        workout.owner = username();
        workout.name = input.name;
        workout.date = input.date;
        workout.sets.clear();
        workout.sets.addAll(input.sets);
        return workouts.save(workout);
    }

    @DeleteMapping("/{id}")
    @Transactional
    @ResponseStatus(NO_CONTENT)
    void delete(@PathVariable long id) {
        workouts.delete(get(id));
    }
}
