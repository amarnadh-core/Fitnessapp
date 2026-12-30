package com.example.fitnessback;

import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;
import static org.springframework.http.HttpStatus.*;

@Entity
class PrivateSquad {
    @Id @GeneratedValue Long id;
    String leader;
    String name;
}

@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"squad_id", "week_start"}))
class Expedition {
    @Id @GeneratedValue Long id;
    @Column(name="squad_id") Long squadId;
    @Column(name="week_start") LocalDate weekStart;
    int target;
    int progress;
    LocalDate unlocked;
}

interface Squads extends JpaRepository<PrivateSquad, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select s from PrivateSquad s where s.id = ?1")
    Optional<PrivateSquad> lock(long id);
}

interface Expeditions extends JpaRepository<Expedition, Long> {
    Optional<Expedition> findBySquadIdAndWeekStart(Long squadId, LocalDate start);
    void deleteBySquadId(long squadId);
}

@Service
class ExpeditionService {
    private final Players players;
    private final Squads squads;
    private final Expeditions quests;
    private final PlayerService users;

    ExpeditionService(Players players, Squads squads, Expeditions quests, PlayerService users) {
        this.players = players;
        this.squads = squads;
        this.quests = quests;
        this.users = users;
    }

    PrivateSquad current(Player player) {
        if (player.squadId == null) throw new ResponseStatusException(NOT_FOUND);
        return squads.lock(player.squadId).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    List<Player> members(PrivateSquad squad) {
        return players.findBySquadIdOrderByUsername(squad.id);
    }

    // Call only while holding the squad lock. A solo founder waits for the second member.
    Optional<Expedition> week(PrivateSquad squad) {
        var existing = quests.findBySquadIdAndWeekStart(squad.id, users.monday());
        if (existing.isPresent()) return existing;
        int count = members(squad).size();
        if (count < 2) return Optional.empty();
        Expedition quest = new Expedition();
        quest.weekStart = users.monday();
        quest.squadId = squad.id;
        quest.target = count * 2;
        return Optional.of(quests.save(quest));
    }

    void contribute(Player player, DailyCredit credit) {
        if (player.squadId == null || credit.squadId != null || credit.creditDay.isBefore(users.monday())
                || credit.creditDay.isBefore(player.memberSince)) return;
        var squad = current(player);
        var quest = week(squad).orElse(null);
        if (quest == null || members(squad).size() < 2) return;
        credit.squadId = squad.id;
        quest.progress++;
        if (quest.progress == quest.target) {
            quest.unlocked = users.today();
            for (var member : members(squad)) member.souvenirs.add(quest.weekStart);
        }
    }
}
