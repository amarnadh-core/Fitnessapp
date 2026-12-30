package com.example.fitnessback;

import jakarta.persistence.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.*;
import java.util.*;

import static org.springframework.http.HttpStatus.*;

@Entity
class SquadInvite {
    @Id UUID id;
    @Version Long version;
    Long squadId;
    String creator;
    String digest;
    Instant expiresAt;

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }
}

interface Invites extends JpaRepository<SquadInvite, UUID> {
    Optional<SquadInvite> findByDigest(String digest);
    List<SquadInvite> findBySquadIdAndExpiresAtAfter(Long squadId, Instant now);
    void deleteBySquadId(long squadId);
    void deleteByCreator(String creator);
    void deleteByExpiresAtLessThanEqual(Instant now);
}

@Entity
class Reaction {
    @Id @GeneratedValue Long id;
    String owner;
    Long squadId;
    Long creditId;
    @Enumerated(EnumType.STRING) Kind kind;
    enum Kind { NICE_WORK, WELL_DONE, CHEERS }
}

interface Reactions extends JpaRepository<Reaction, Long> {
    Optional<Reaction> findByOwnerAndCreditId(String owner, long creditId);
    List<Reaction> findBySquadId(long squadId);
    void deleteBySquadId(long squadId);
    void deleteByOwner(String owner);
    void deleteByCreditIdIn(Collection<Long> ids);
}

@RestController
@RequestMapping("/api/squad")
@Transactional
class SquadController {
    private final PlayerService users;
    private final ExpeditionService expedition;
    private final Squads squads;
    private final Expeditions quests;
    private final Credits credits;
    private final Invites invites;
    private final Reactions reactions;

    SquadController(PlayerService users, ExpeditionService expedition, Squads squads, Expeditions quests,
                    Credits credits, Invites invites, Reactions reactions) {
        this.users = users;
        this.expedition = expedition;
        this.squads = squads;
        this.quests = quests;
        this.credits = credits;
        this.invites = invites;
        this.reactions = reactions;
    }

    record Create(@NotBlank @Size(max=60) String name) {}
    record Member(String username, Gear avatar, List<LocalDate> days) {}
    record Progress(LocalDate monday, int target, int contributions, LocalDate souvenirUnlockedOn) {}
    record Team(String name, String leader, List<Member> members, Progress expedition) {}
    record InviteInfo(UUID id, Instant expiresAt, String token) {}
    record Join(@NotBlank @Size(max=100) String token) {}
    record Moment(Long id, String username, LocalDate day, Map<Reaction.Kind, Long> counts, Reaction.Kind mine) {}
    record Feed(List<Moment> contributions, LocalDate milestone) {}
    record React(@NotNull Reaction.Kind kind) {}

    private Player me(Principal user) { return users.lock(user.getName()); }

    @PostMapping
    @ResponseStatus(CREATED)
    void create(Principal user, @Valid @RequestBody Create input) {
        var player = me(user);
        if (player.squadId != null) throw new ResponseStatusException(CONFLICT);
        var squad = new PrivateSquad();
        squad.name = input.name().trim();
        squad.leader = player.username;
        player.squadId = squads.save(squad).id;
        player.memberSince = users.today();
    }

    private List<DailyCredit> contributions(PrivateSquad squad) {
        return credits.findBySquadIdAndCreditDayBetweenOrderByCreditDayDescIdDesc(
            squad.id, users.monday(), users.monday().plusDays(6));
    }

    @GetMapping
    Team overview(Principal user) {
        var player = me(user);
        var squad = expedition.current(player);
        var progress = expedition.week(squad)
            .map(q -> new Progress(q.weekStart, q.target, q.progress, q.unlocked)).orElse(null);
        var contributions = contributions(squad);
        var members = expedition.members(squad).stream().map(member -> new Member(
            member.username, member.equipped, contributions.stream()
                .filter(day -> day.owner.equals(member.username)).map(day -> day.creditDay).toList())).toList();
        return new Team(squad.name, squad.leader, members, progress);
    }

    @PostMapping("/invites")
    @ResponseStatus(CREATED)
    InviteInfo invite(Principal user) {
        var squad = expedition.current(me(user));
        if (expedition.members(squad).size() >= 8) throw new ResponseStatusException(CONFLICT);
        var token = UUID.randomUUID().toString();
        var invite = new SquadInvite();
        invite.id = UUID.randomUUID();
        invite.creator = user.getName();
        invite.digest = SquadInvite.hash(token);
        invite.expiresAt = users.clock.instant().plus(Duration.ofHours(72));
        invite.squadId = squad.id;
        invites.save(invite);
        return new InviteInfo(invite.id, invite.expiresAt, token);
    }

    @GetMapping("/invites")
    List<InviteInfo> list(Principal user) {
        var squad = expedition.current(me(user));
        return invites.findBySquadIdAndExpiresAtAfter(squad.id, users.clock.instant()).stream()
            .filter(i -> i.creator.equals(user.getName()) || squad.leader.equals(user.getName()))
            .map(i -> new InviteInfo(i.id, i.expiresAt, null)).toList();
    }

    @DeleteMapping("/invites/{id}")
    @ResponseStatus(NO_CONTENT)
    void revoke(Principal user, @PathVariable UUID id) {
        var squad = expedition.current(me(user));
        var invite = invites.findById(id).filter(i -> i.squadId.equals(squad.id))
            .filter(i -> i.creator.equals(user.getName()) || squad.leader.equals(user.getName()))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        invites.delete(invite);
    }

    @PostMapping("/join")
    @ResponseStatus(NO_CONTENT)
    void join(Principal user, @Valid @RequestBody Join input) {
        var player = me(user);
        if (player.squadId != null) throw new ResponseStatusException(CONFLICT);
        var invite = invites.findByDigest(SquadInvite.hash(input.token()))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        var squad = squads.lock(invite.squadId).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        if (!invite.expiresAt.isAfter(users.clock.instant()) || !invites.existsById(invite.id))
            throw new ResponseStatusException(NOT_FOUND);
        var members = expedition.members(squad);
        if (members.size() >= 8) throw new ResponseStatusException(CONFLICT);
        if (members.stream().anyMatch(m -> m.blocked.contains(player.username) || player.blocked.contains(m.username)))
            throw new ResponseStatusException(FORBIDDEN);
        expedition.week(squad);
        player.squadId = squad.id;
        player.memberSince = users.today();
        invites.delete(invite);
        expedition.week(squad);
    }

    @GetMapping("/activity")
    Feed activity(Principal user) {
        var squad = expedition.current(me(user));
        var members = expedition.members(squad).stream().map(m -> m.username).toList();
        var votes = reactions.findBySquadId(squad.id);
        var moments = contributions(squad).stream().filter(day -> members.contains(day.owner)).map(day -> {
            var counts = new EnumMap<Reaction.Kind,Long>(Reaction.Kind.class);
            Reaction.Kind own = null;
            for (var vote : votes) {
                if (!vote.creditId.equals(day.id) || !members.contains(vote.owner)) continue;
                counts.merge(vote.kind, 1L, Long::sum);
                if (vote.owner.equals(user.getName())) own = vote.kind;
            }
            return new Moment(day.id, day.owner, day.creditDay, counts, own);
        }).toList();
        return new Feed(moments, expedition.week(squad).map(q -> q.unlocked).orElse(null));
    }

    @PutMapping("/activity/{id}/reaction")
    @ResponseStatus(NO_CONTENT)
    void react(Principal user, @PathVariable long id, @Valid @RequestBody React input) {
        var squad = expedition.current(me(user));
        var day = contributions(squad).stream().filter(d -> d.id.equals(id))
            .findFirst().orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
        if (expedition.members(squad).stream().noneMatch(m -> m.username.equals(day.owner)))
            throw new ResponseStatusException(NOT_FOUND);
        var vote = reactions.findByOwnerAndCreditId(user.getName(), id).orElseGet(Reaction::new);
        vote.owner = user.getName();
        vote.squadId = squad.id;
        vote.creditId = id;
        vote.kind = input.kind();
        reactions.save(vote);
    }

    @DeleteMapping("/activity/{id}/reaction")
    @ResponseStatus(NO_CONTENT)
    void unreact(Principal user, @PathVariable long id) {
        reactions.findByOwnerAndCreditId(user.getName(), id).ifPresent(reactions::delete);
    }

    @Scheduled(fixedDelayString="PT1H")
    public void expireInvites() { invites.deleteByExpiresAtLessThanEqual(users.clock.instant()); }

    @DeleteMapping("/membership")
    @ResponseStatus(NO_CONTENT)
    void leave(Principal user) {
        leaveSquad(me(user));
    }

    void leaveSquad(Player player) {
        if (player.squadId == null) return;
        var squad = expedition.current(player);
        var remaining = expedition.members(squad).stream().filter(p -> !p.username.equals(player.username)).toList();
        invites.deleteByCreator(player.username);
        reactions.deleteByOwner(player.username);
        player.squadId = null;
        player.memberSince = null;
        if (remaining.isEmpty()) {
            invites.deleteBySquadId(squad.id);
            reactions.deleteBySquadId(squad.id);
            quests.deleteBySquadId(squad.id);
            squads.delete(squad);
        } else if (squad.leader.equals(player.username)) {
            squad.leader = remaining.getFirst().username;
        }
    }
}
