package com.example.fitnessback;

import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Entity
class WeeklyRoutine {
    @Id
    @GeneratedValue
    Long id;
    String owner;
    String name;
    LocalDate startsOn;
    LocalDate endsOn;
    int weekdayMask;

    @ElementCollection(fetch = FetchType.EAGER)
    @OrderColumn(name = "set_index")
    List<Workout.ExerciseSet> sets = new ArrayList<>();

    protected WeeklyRoutine() {}

    WeeklyRoutine(String username, Routine routine, LocalDate start, Set<DayOfWeek> days) {
        owner = username;
        name = routine.name;
        sets.addAll(routine.sets);
        startsOn = start;
        endsOn = LocalDate.of(9999, 12, 31);
        for (var day : days) weekdayMask |= 1 << day.getValue();
    }

    boolean includes(LocalDate date) {
        return !date.isBefore(startsOn) && !date.isAfter(endsOn)
            && (weekdayMask & (1 << date.getDayOfWeek().getValue())) != 0;
    }
}

interface WeeklyRepository extends JpaRepository<WeeklyRoutine, Long> {
    void deleteByOwner(String owner);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<WeeklyRoutine> findByOwnerAndStartsOnLessThanEqualAndEndsOnGreaterThanEqualOrderById(
        String owner, LocalDate end, LocalDate start);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<WeeklyRoutine> findByIdAndOwner(long id, String owner);
}
