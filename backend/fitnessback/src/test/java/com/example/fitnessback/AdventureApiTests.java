package com.example.fitnessback;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = {
    "fitness.password-login=true",
    "spring.datasource.url=jdbc:h2:mem:adventure",
    "adventure.targets.gate.kind=CHECKPOINT", "adventure.targets.gate.name=Test gate",
    "adventure.targets.gate.latitude=1", "adventure.targets.gate.longitude=2",
    "adventure.targets.gold.kind=COIN", "adventure.targets.gold.name=Test coin",
    "adventure.targets.gold.latitude=1", "adventure.targets.gold.longitude=2"
})
class AdventureApiTests {
    @Test
    void strengthRecordsAndCustomExerciseNamesAreOwnerScoped() throws Exception {
        var owner = account();
        var other = account();
        String body = """
            {"name":"Pull","date":"2026-12-24","sets":[
             {"exercise":"Test row","reps":8,"weightKg":10.25},
             {"exercise":"test ROW","reps":5,"weightKg":20},
             {"exercise":"Squat","reps":8,"weightKg":90}]}
            """;
        call(owner,body(post("/api/workouts"),body),201);
        call(owner,body(post("/api/workouts"),body),201);
        var records = call(owner,get("/api/training/progress").param("exercise","TEST ROW"),200);
        assertEquals(2,records.at("/days/0/sessions").asInt());
        assertEquals(26,records.at("/days/0/reps").asInt());
        assertEquals(364.0,records.at("/records/volumeKg/amount").asDouble());
        assertEquals(20.0,records.at("/records/weightKg/amount").asDouble());
        assertEquals(1,call(owner,get("/api/training/exercises").param("search","test row"),200).size());
        assertTrue(call(other,get("/api/training/exercises").param("search","test row"),200).isEmpty());
        assertTrue(call(other,get("/api/training/progress").param("exercise","test row"),200).get("days").isEmpty());
        assertTrue(call(owner,get("/api/training/catalog"),200).size() > 40);
    }

    @org.springframework.boot.test.context.TestConfiguration
    static class TimeConfig {
        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        Clock testClock() { return new CalendarClock(); }
    }

    static class CalendarClock extends Clock {
        Instant simulated;
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return Clock.fixed(instant(),zone); }
        public Instant instant() { return simulated == null ? Instant.now() : simulated; }
    }

    @AfterEach
    void resetTime() { ((CalendarClock) clock).simulated = null; }

    @Test
    void aPersonalPinIsPrivateAndRequiresAnAccurateFix() throws Exception {
        var time = (CalendarClock) clock;
        time.simulated = Instant.parse("2027-02-03T12:00:00Z");
        var name = account();
        var start = """
            {"clientId":"%s","mode":"WALK","checkpoint":"@pin","pin":{"latitude":51.001,"longitude":1.0}}
            """.formatted(UUID.randomUUID());
        call(name,body(post("/api/sessions"),start.replace("51.001","91.0")),400);
        call(name,body(post("/api/sessions"),start.replace("@pin","gate")),400);
        var summary = call(name,body(post("/api/sessions"),start),200);
        assertEquals(51.001,summary.at("/pin/latitude").asDouble());
        String url = "/api/sessions/" + summary.get("id");
        var bad = """
            {"latitude":51.001,"longitude":1.0,"accuracy":65}
            """;
        assertFalse(call(name,body(post(url+"/points"),bad),200).get("reached").asBoolean());
        time.simulated = time.instant().plusSeconds(12);
        assertTrue(call(name,body(post(url+"/points"),bad.replace("65","6")),200).get("reached").asBoolean());
        assertEquals(0,call(name,post(url+"/FINISH"),200).get("coins").asInt());
        time.simulated = time.instant().plus(Duration.ofDays(31));
        context.getBean(SessionController.class).expireRoutes();
        assertTrue(call(name,get(url),200).path("pin").isNull());
    }

    @Test
    void loopRequiresLeavingAndReturningWithGoodGpsAndDoesNotGrantCatalogCoins() throws Exception {
        var time = (CalendarClock) clock;
        time.simulated = Instant.parse("2027-01-04T12:00:00Z");
        var name = account();
        var matches = call(name,body(post("/api/targets/nearby"),"{\"latitude\":51,\"longitude\":1}"),200);
        assertEquals("@start",matches.at("/0/id").asText());
        var start = """
            {"clientId":"%s","mode":"WALK","checkpoint":"@start"}
            """.formatted(UUID.randomUUID());
        call(name,body(post("/api/sessions"),start.replace("WALK","INDOOR").replace("{","{\"place\":\"HOME\",")),400);
        var path = "/api/sessions/" + call(name,body(post("/api/sessions"),start),200).get("id");
        var home = """
            {"latitude":51,"longitude":1,"accuracy":5}
            """;
        var away = home.replace(":51,",":51.0006,");
        for (String point : List.of(home,away.replace(":5}",":80}"),home,away)) {
            time.simulated = time.instant().plusSeconds(12);
            assertFalse(call(name,body(post(path+"/points"),point),200).get("reached").asBoolean());
        }
        assertTrue(call(name,post(path+"/PAUSE"),200).get("leftOrigin").asBoolean());
        call(name,post(path+"/RESUME"),200);
        time.simulated = time.instant().plusSeconds(12);
        assertTrue(call(name,body(post(path+"/points"),home),200).get("reached").asBoolean());
        assertEquals(0,call(name,post(path+"/FINISH"),200).get("coins").asInt());
    }

    @Test
    void squadTargetIsFrozenAndWeeklyGoalsRollOver() throws Exception {
        var time = (CalendarClock) clock;
        time.simulated = Instant.parse("2027-01-04T12:00:00Z");
        var host = account();
        var guest = account();
        var third = account();
        call(host,body(put("/api/me/goal"),"{\"days\":3}"),204);
        call(host,body(put("/api/me/goal"),"{\"days\":5}"),204);
        call(host,body(post("/api/squad"),"{\"name\":\"Park\"}"),201);
        var expired = call(host,post("/api/squad/invites"),201);
        for (String member : List.of(guest, third)) {
            var invitation = call(host,post("/api/squad/invites"),201);
            call(member,body(post("/api/squad/join"),"{\"token\":"+invitation.get("token")+"}"),204);
        }
        for (int i=0;i<2;i++) {
            offline(host,indoor(time.instant()));
            offline(guest,indoor(time.instant()));
            time.simulated = time.instant().plus(Duration.ofDays(1));
        }
        var team = call(host,get("/api/squad"),200);
        assertEquals(4,team.at("/expedition/target").asInt());
        assertEquals(4,team.at("/expedition/contributions").asInt());
        assertEquals(1,call(third,get("/api/me"),200).get("souvenirs").size());
        assertEquals(3,call(host,get("/api/me"),200).get("goal").asInt());
        time.simulated = time.instant().plus(Duration.ofDays(5));
        call(account(),body(post("/api/squad/join"),"{\"token\":"+expired.get("token")+"}"),404);
        assertEquals(5,call(host,get("/api/me"),200).get("goal").asInt());
        var fresh = call(guest,get("/api/squad"),200);
        assertEquals(6,fresh.at("/expedition/target").asInt());
        assertEquals(0,fresh.at("/expedition/contributions").asInt());
    }

    @Test
    void routeRetentionAndReconnectingAnActiveSession() throws Exception {
        var time = (CalendarClock) clock;
        time.simulated = Instant.parse("2027-01-04T12:00:00Z");
        var name = account();
        var key = UUID.randomUUID();
        String start = "{\"clientId\":\""+key+"\",\"mode\":\"WALK\"}";
        var session = call(name,body(post("/api/sessions"),start),200);
        String url = "/api/sessions/" + session.get("id");
        String fix = "{\"latitude\":1,\"longitude\":2,\"accuracy\":4}";
        call(name,body(post(url+"/points"),fix),200);
        Instant first = time.instant();
        time.simulated = first.plusSeconds(120);
        String sync = """
            {"session":%s,"intervals":[{"start":"%s","end":"%s",
              "samples":[{"at":"%s","fix":%s}]}]}
            """.formatted(start,first,first.plusSeconds(20),first,fix);
        var receipt = offline(name,sync);
        assertEquals(20000,receipt.get("activeMillis").asInt());
        assertEquals(1,call(name,get(url+"/route"),200).size());
        time.simulated = first.plus(Duration.ofDays(31));
        assertTrue(call(name,get(url+"/route"),200).isEmpty());
        context.getBean(SessionController.class).expireRoutes();
        assertTrue(context.getBean(TrackPoints.class).findAll().stream().noneMatch(p -> p.owner.equals(name)));
        assertEquals(receipt,call(name,get(url),200));
    }

    @Test
    void offlineSegmentsDoNotBridgePausesOrExceedTheCap() throws Exception {
        var owner = account();
        var end = clock.instant().minusSeconds(1);
        String payload = """
            {"session":{"clientId":"%s","mode":"WALK","checkpoint":"gate"},
             "intervals":[{"start":"%s","end":"%s",
               "samples":[{"at":"%s","fix":{"latitude":1,"longitude":2,"accuracy":5}}]},
               {"start":"%s","end":"%s",
               "samples":[{"at":"%s","fix":{"latitude":1.0005,"longitude":2,"accuracy":6}}]}]}
            """;
        String first = payload.formatted(UUID.randomUUID(),end.minusSeconds(40),end.minusSeconds(30),
            end.minusSeconds(38),end.minusSeconds(10),end,end.minusSeconds(8));
        var result = offline(owner,first);
        assertEquals(4,result.get("coins").asInt());
        assertEquals(20000,result.get("activeMillis").asInt());
        assertEquals(0.0,result.get("metres").asDouble());
        assertEquals(result,offline(owner,first));
        for (int i=0;i<28;i++) {
            var next = offline(owner,first.replace(result.get("clientId").asText(), UUID.randomUUID().toString()));
            assertEquals(i < 26 ? 1 : 0,next.get("coins").asInt());
            assertEquals(0,next.get("xp").asInt());
        }
        assertEquals(30,call(owner,get("/api/me"),200).get("coinsToday").asInt());
        String wrong = first.replace(result.get("clientId").asText(), UUID.randomUUID().toString())
            .replace(end.minusSeconds(38).toString(),end.minusSeconds(18).toString());
        call(owner,body(post("/api/sessions/offline"),wrong),400);
    }

    @Test
    void removingAccountExpiresEveryBrowserSession() throws Exception {
        String username = account();
        var devices = new ArrayList<org.springframework.mock.web.MockHttpSession>();
        for (int i=0;i<2;i++) {
            var login = mvc.perform(post("/api/login").with(csrf()).param("username",username)
                .param("password","test-only-pass")).andReturn();
            assertEquals(204,login.getResponse().getStatus());
            devices.add((org.springframework.mock.web.MockHttpSession) login.getRequest().getSession(false));
        }
        var deletion = mvc.perform(body(delete("/api/me"),"{\"password\":\"test-only-pass\"}")
            .session(devices.getFirst()).with(csrf())).andReturn();
        assertEquals(204,deletion.getResponse().getStatus());
        assertEquals(401,mvc.perform(get("/api/workouts").session(devices.getLast())).andReturn()
            .getResponse().getStatus());
    }

    @Autowired WebApplicationContext context;
    @Autowired Accounts accounts;
    @Autowired org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder encoder;
    @Autowired Clock clock;
    MockMvc mvc;
    final ObjectMapper json = new ObjectMapper();

    @BeforeEach
    void setup() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
    }

    String account() {
        var a = new Account();
        a.username = "a" + UUID.randomUUID().toString().replace("-", "").substring(0,15);
        a.passwordHash = encoder.encode("test-only-pass");
        accounts.saveAndFlush(a);
        return a.username;
    }

    JsonNode call(String name, MockHttpServletRequestBuilder req, int expected) throws Exception {
        var response = mvc.perform(req.with(user(name)).with(csrf())).andReturn().getResponse();
        var body = response.getContentAsString();
        assertEquals(expected, response.getStatus(), body);
        return body.isBlank() ? null : json.readTree(body);
    }

    MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder req, String value) {
        return req.contentType("application/json").content(value);
    }

    String indoor(Instant end) {
        return """
            {"session":{"clientId":"%s","mode":"INDOOR","place":"HOME"},
             "intervals":[{"start":"%s","end":"%s"}]}
            """.formatted(UUID.randomUUID(), end.minusSeconds(90), end);
    }

    JsonNode offline(String name, String payload) throws Exception {
        return call(name,body(post("/api/sessions/offline"),payload),200);
    }

    @Test
    void dailyBonusesAreIndependentOfRetriesAndDeletion() throws Exception {
        String name = account();
        Instant end = clock.instant().minusSeconds(5);
        var payload = indoor(end);
        var receipt = offline(name, payload);
        assertEquals(10, receipt.get("xp").asInt());
        assertEquals(2, receipt.get("coins").asInt());
        assertEquals(90000, receipt.get("activeMillis").asLong());
        assertEquals(receipt, offline(name,payload));
        String url = "/api/sessions/" + receipt.get("id");
        call(name, delete(url), 204);
        call(name, get(url), 404);
        call(name, body(post("/api/sessions/offline"),payload),404);
        var another = offline(name, indoor(end));
        assertEquals(0, another.get("xp").asInt());
        assertEquals(0, another.get("coins").asInt());
        call(name, body(post("/api/sessions/offline"),indoor(end.plusSeconds(600))),400);
        call(name, put("/api/me/wardrobe/VOLT_CAP"),409);
        for (int i=1;i<=3;i++) offline(name, indoor(end.minus(Duration.ofDays(i))));
        call(name, put("/api/me/wardrobe/VOLT_CAP"),204);
        call(name, put("/api/me/wardrobe/VOLT_CAP"),204);
        var profile = call(name,get("/api/me"),200);
        assertEquals(0,profile.get("coins").asInt());
        assertEquals(40,profile.get("xpToDate").asInt());
    }

    @Test
    void pausedGpsAndPrivateTracks() throws Exception {
        var name = account();
        var other = account();
        String start = """
            {"clientId":"%s","mode":"WALK","checkpoint":"gate"}
            """.formatted(UUID.randomUUID());
        String path = "/api/sessions/" + call(name,body(post("/api/sessions"),start),200).get("id");
        String fix = """
            {"latitude":1,"longitude":2,"accuracy":8}
            """;
        call(other,get(path + "/route"),404);
        call(other,post(path + "/FINISH"),404);
        call(name,body(post(path + "/points"),fix.replace(":8",":90")),200);
        assertTrue(call(name,get(path+"/route"),200).isEmpty());
        call(name,body(post(path + "/points"),fix),200);
        var pause = call(name,post(path + "/PAUSE"),200);
        call(name,body(post(path + "/points"),fix),409);
        assertEquals(pause,call(name,get(path),200));
        call(name,post(path + "/RESUME"),200);
        call(name,body(post(path + "/points"),fix),200);
        var receipt = call(name,post(path + "/FINISH"),200);
        assertEquals(4,receipt.get("coins").asInt());
        assertEquals(1,receipt.get("pickups").asInt());
        assertEquals(receipt,call(name,post(path + "/FINISH"),200));
        assertEquals(2,call(name,get(path + "/route"),200).size());
        call(name,delete(path),204);
        call(name,get(path+"/route"),404);
    }

    @Test
    void membershipAndContributionPrivacy() throws Exception {
        String host = account();
        String guest = account();
        String stranger = account();
        call(host,body(post("/api/squad"),"{\"name\":\"Hills\"}"),201);
        var invite = call(host,post("/api/squad/invites"),201);
        String token = "{\"token\":" + invite.get("token") + "}";
        call(guest,body(post("/api/squad/join"),token),204);
        call(stranger,body(post("/api/squad/join"),token),404);
        call(stranger,get("/api/squad/activity"),404);
        var end = clock.instant().minusSeconds(2);
        assertTrue(offline(host, indoor(end)).get("contributed").asBoolean());
        assertFalse(offline(host, indoor(end)).get("contributed").asBoolean());
        var squad = call(guest,get("/api/squad"),200);
        assertEquals(4,squad.at("/expedition/target").asInt());
        assertEquals(1,squad.at("/expedition/contributions").asInt());
        var activity = call(guest,get("/api/squad/activity"),200);
        var moment = activity.at("/contributions/0");
        assertEquals(host,moment.get("username").asText());
        assertFalse(activity.toString().contains("startedAt"));
        assertFalse(activity.toString().contains("latitude"));
        String react = "/api/squad/activity/" + moment.get("id") + "/reaction";
        call(guest,body(put(react),"{\"kind\":\"CHEERS\"}"),204);
        call(stranger,body(put(react),"{\"kind\":\"CHEERS\"}"),404);
        call(guest,put("/api/me/blocks/" + host),204);
        call(guest,get("/api/squad"),404);
        var again = call(host,post("/api/squad/invites"),201);
        call(guest,body(post("/api/squad/join"),"{\"token\":"+again.get("token")+"}"),403);
        call(host,delete("/api/squad/invites/"+again.get("id").asText()),204);
        call(stranger,body(post("/api/squad/join"),"{\"token\":"+again.get("token")+"}"),404);
    }

    @Test
    void deleteRequiresPasswordAndErasesHistory() throws Exception {
        String name = account();
        offline(name, indoor(clock.instant().minusSeconds(2)));
        call(name,body(delete("/api/me"),"{\"password\":\"bad-password\"}"),403);
        assertTrue(accounts.existsById(name));
        call(name,body(delete("/api/me"),"{\"password\":\"test-only-pass\"}"),204);
        assertFalse(accounts.existsById(name));
        call(name,get("/api/me"),401);
        assertTrue(call(name,get("/api/sessions"),200).isEmpty());
    }
}
