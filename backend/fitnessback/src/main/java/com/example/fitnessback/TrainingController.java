package com.example.fitnessback;

import org.springframework.core.io.ClassPathResource;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import jakarta.persistence.EntityManager;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;


import static org.springframework.http.HttpStatus.BAD_REQUEST;

@RestController
@RequestMapping("/api/training")
@Transactional(readOnly = true)
class TrainingController {
    private final EntityManager db;
    private final List<Exercise> builtIns;

    TrainingController(EntityManager db, ObjectMapper mapper) throws IOException {
        this.db = db;
        try (var stream = new ClassPathResource("exercises.json").getInputStream()) {
            builtIns = List.of(mapper.readValue(stream, Exercise[].class));
        }
    }

    record Exercise(String name, String muscle, String equipment) {}

    @GetMapping("/catalog")
    List<Exercise> catalog() { return builtIns; }

    @GetMapping("/exercises")
    List<Exercise> library(Principal user, @RequestParam(defaultValue="") String search,
                           @RequestParam(defaultValue="") String muscle,
                           @RequestParam(defaultValue="") String equipment) {
        var names = new TreeMap<String,Exercise>(String.CASE_INSENSITIVE_ORDER);
        for (var item : builtIns) names.put(item.name(),item);
        for (String entity : List.of("Workout","Routine")) {
            var custom = db.createQuery("select distinct s.exercise from " + entity +
                " w join w.sets s where w.owner = :owner", String.class)
                .setParameter("owner",user.getName()).getResultList();
            for (String name : custom) {
                String label = name.strip();
                names.putIfAbsent(label,new Exercise(label,"Other","Other"));
            }
        }
        String term = search.strip().toLowerCase(Locale.ROOT);
        return names.values().stream().filter(item -> item.name().toLowerCase(Locale.ROOT).contains(term))
            .filter(item -> muscle.isBlank() || muscle.equalsIgnoreCase(item.muscle()))
            .filter(item -> equipment.isBlank() || equipment.equalsIgnoreCase(item.equipment())).toList();
    }

    record Daily(LocalDate date, long sessions, long sets, long reps, int bestReps,
                 BigDecimal weightKg, BigDecimal bestSetKg, BigDecimal volumeKg) {}
    record RecordValue(LocalDate date, BigDecimal amount) {}
    record Chart(List<Daily> days, Map<String,RecordValue> records) {}

    private void best(Map<String,RecordValue> records, String metric, Daily day, BigDecimal amount) {
        var prior = records.get(metric);
        if (amount.signum() > 0 && (prior == null || amount.compareTo(prior.amount()) > 0))
            records.put(metric, new RecordValue(day.date(),amount));
    }

    @GetMapping("/progress")
    Chart chart(Principal user, @RequestParam String exercise,
                @RequestParam(required=false) LocalDate from, @RequestParam(required=false) LocalDate to) {
        if (exercise.isBlank() || exercise.length() > 100 || (from != null && to != null && from.isAfter(to)))
            throw new ResponseStatusException(BAD_REQUEST);
        var query = db.createQuery("""
            select w.date, count(distinct w.id), count(s.reps), sum(s.reps), max(s.reps),
                   max(s.weightKg), max(s.weightKg * s.reps), sum(s.weightKg * s.reps)
            from Workout w join w.sets s
            where w.owner = :owner and lower(trim(s.exercise)) = :exercise
            group by w.date order by w.date
            """,Daily.class);
        var results = query.setParameter("owner",user.getName())
            .setParameter("exercise",exercise.strip().toLowerCase(Locale.ROOT)).getResultList();
        var records = new LinkedHashMap<String,RecordValue>();
        var days = new ArrayList<Daily>();
        for (Daily day : results) {
            if (from != null && day.date().isBefore(from) || to != null && day.date().isAfter(to)) continue;
            days.add(day);
            best(records,"weightKg",day,day.weightKg());
            best(records,"bestReps",day,BigDecimal.valueOf(day.bestReps()));
            best(records,"bestSetKg",day,day.bestSetKg());
            best(records,"volumeKg",day,day.volumeKg());
            best(records,"reps",day,BigDecimal.valueOf(day.reps()));
        }
        return new Chart(days,records);
    }
}
