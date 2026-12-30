package com.example.fitnessback;

import jakarta.persistence.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.security.Principal;
import java.util.List;
import java.util.Optional;

import static org.springframework.http.HttpStatus.*;

@Entity
public class Routine {
    @Id
    @GeneratedValue
    private Long id;

    private String owner;

    @NotBlank
    @Size(max = 100)
    public String name;

    @ElementCollection(fetch = FetchType.EAGER)
    @OrderColumn(name = "set_index")
    @NotNull
    @Size(min = 1, max = 500)
    public List<Workout.@NotNull @Valid ExerciseSet> sets;

    public Long getId() {
        return id;
    }

    void assignTo(String username) {
        owner = username;
    }
}

interface RoutineRepository extends JpaRepository<Routine, Long> {
    void deleteByOwner(String owner);
    List<Routine> findAllByOwnerOrderByNameAsc(String owner);
    Optional<Routine> findByIdAndOwner(long id, String owner);
}

@RestController
@RequestMapping("/api/routines")
class RoutineController {
    private final RoutineRepository routines;

    RoutineController(RoutineRepository routines) {
        this.routines = routines;
    }

    @GetMapping
    List<Routine> list(Principal user) {
        return routines.findAllByOwnerOrderByNameAsc(user.getName());
    }

    @PostMapping
    ResponseEntity<Routine> create(Principal user, @Valid @RequestBody Routine input) {
        Routine routine = new Routine();
        routine.assignTo(user.getName());
        routine.name = input.name;
        routine.sets = input.sets;
        routines.save(routine);
        return ResponseEntity.created(URI.create("/api/routines/" + routine.getId())).body(routine);
    }

    @DeleteMapping("/{id}")
    @Transactional
    @ResponseStatus(NO_CONTENT)
    void delete(Principal user, @PathVariable long id) {
        routines.delete(routines.findByIdAndOwner(id, user.getName())
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND)));
    }
}
