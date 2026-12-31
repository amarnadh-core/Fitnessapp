package com.example.fitnessback;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

import static org.springframework.http.HttpStatus.*;

@Component
@Validated
@ConfigurationProperties(prefix = "adventure")
class TrailTargets {
    static final String LOOP = "@start";
    enum Kind { COIN, CHECKPOINT }
    record Target(@NotNull Kind kind, @NotBlank @Size(max=80) String name,
                  @Min(-90) @Max(90) double latitude, @Min(-180) @Max(180) double longitude,
                  String surface, String access, String lighting) {}

    private Map<String, @Valid Target> targets = Map.of();

    public Map<String, Target> getTargets() { return targets; }
    public void setTargets(Map<String, Target> targets) { this.targets = Map.copyOf(targets); }

    static double metres(double lat, double lon, double otherLat, double otherLon) {
        double a = Math.pow(Math.sin(Math.toRadians(otherLat - lat) / 2), 2)
            + Math.cos(Math.toRadians(lat)) * Math.cos(Math.toRadians(otherLat))
            * Math.pow(Math.sin(Math.toRadians(otherLon - lon) / 2), 2);
        return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
    }
}

@RestController
@RequestMapping("/api/targets")
class TargetController {
    private final TrailTargets catalog;

    TargetController(TrailTargets catalog) { this.catalog = catalog; }

    record Nearby(@NotNull @Min(-90) @Max(90) Double latitude,
                  @NotNull @Min(-180) @Max(180) Double longitude) {}
    record Match(String id, TrailTargets.Target target, long straightLineMetres) {}

    // Use a body so the player's position isn't placed in URL logs.
    @PostMapping("/nearby")
    List<Match> nearby(@Valid @RequestBody Nearby input) {
        var matches = catalog.getTargets().entrySet().stream().map(entry -> {
            var point = entry.getValue();
            return new Match(entry.getKey(), point, Math.round(TrailTargets.metres(
                input.latitude(), input.longitude(), point.latitude(), point.longitude())));
        }).filter(m -> m.straightLineMetres() <= 2000)
          .sorted(Comparator.comparingLong(Match::straightLineMetres)).limit(30).toList();
        if (matches.stream().anyMatch(m -> m.target().kind() == TrailTargets.Kind.CHECKPOINT)) return matches;
        // This is a personal loop, not a verified destination. The first accepted fix anchors it.
        var items = new ArrayList<>(matches.subList(0, Math.min(29, matches.size())));
        items.addFirst(new Match(TrailTargets.LOOP, new TrailTargets.Target(TrailTargets.Kind.CHECKPOINT,
            "Return to start", input.latitude(), input.longitude(), null, null, null), 0));
        return items;
    }
}
