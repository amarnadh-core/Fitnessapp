package com.example.fitnessback;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
public class Workout {
    @Id
    @GeneratedValue
    private Long id;

    @com.fasterxml.jackson.annotation.JsonIgnore
    String owner;

    @ManyToOne
    @JoinColumn(name = "schedule_id", unique = true)
    @com.fasterxml.jackson.annotation.JsonIgnore
    ScheduledWorkout schedule;

    public Long getScheduleId() {
        return schedule == null ? null : schedule.getId();
    }

    @NotBlank
    @Size(max = 100)
    public String name;

    @NotNull
    public LocalDate date;

    @ElementCollection(fetch = FetchType.EAGER)
    @OrderColumn(name = "set_index")
    @Size(min = 1, max = 500)
    @NotNull
    public List<@NotNull @jakarta.validation.Valid ExerciseSet> sets = new ArrayList<>();

    public Long getId() {
        return id;
    }

    @Embeddable
    public static class ExerciseSet {
        @NotBlank
        @Size(max = 100)
        public String exercise;

        @Positive
        public int reps;

        @NotNull
        @PositiveOrZero
        @Digits(integer = 5, fraction = 2)
        @Column(precision = 7, scale = 2)
        public BigDecimal weightKg;
    }
}
