package com.example.fitnessback;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:workouts","fitness.password-login=true"})
class WorkoutApiTests {
    @Test
    void repeatingPlansKeepIndividualChanges(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity())
            .defaultRequest(get("/").with(user("repeat")).with(csrf())).build();
        String routine = """
            {"name":"Legs","sets":[{"exercise":"Squat","reps":8,"weightKg":60}]}
            """;
        String url = mvc.perform(post("/api/routines").contentType("application/json").content(routine))
            .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        String body = """
            {"routineId":%s,"date":"2026-12-30","days":["MONDAY","WEDNESDAY","FRIDAY"]}
            """.formatted(url.substring(url.lastIndexOf('/') + 1));
        mvc.perform(post("/api/schedule/weekly").contentType("application/json").content(body))
            .andExpect(status().isCreated());
        mvc.perform(delete(url)).andExpect(status().isNoContent());
        String week = "/api/schedule?start=2026-12-28";
        String next = "/api/schedule?start=2027-01-04";
        String json = mvc.perform(get(week)).andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[1].scheduledDate").value("2027-01-01"))
            .andReturn().getResponse().getContentAsString();
        var rows = new tools.jackson.databind.ObjectMapper().readTree(json);
        String first = "/api/schedule/" + rows.get(0).get("id").asLong();
        String second = "/api/schedule/" + rows.get(1).get("id").asLong();
        mvc.perform(put(first + "/skip").with(user("guest")).contentType("application/json")
            .content("{\"skipped\":true}")).andExpect(status().isNotFound());
        mvc.perform(put(first + "/skip").contentType("application/json").content("{\"skipped\":true}"))
            .andExpect(status().isNoContent());
        mvc.perform(post("/api/workouts?scheduleId=" + rows.get(0).get("id").asLong())
            .contentType("application/json").content(routine.replace("{\"name\"", "{\"date\":\"2026-12-30\",\"name\"")))
            .andExpect(status().isConflict());
        mvc.perform(put(second).contentType("application/json").content("""
            {"date":"2027-01-05","name":"Light","sets":[{"exercise":"Squat","reps":4,"weightKg":30}]}
            """)).andExpect(status().isOk());
        mvc.perform(get(week)).andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].skipped").value(true));
        mvc.perform(get(next)).andExpect(jsonPath("$.length()").value(4))
            .andExpect(jsonPath("$[1].name").value("Light"))
            .andExpect(jsonPath("$[2].sets[0].reps").value(8));
        mvc.perform(get(next)).andExpect(jsonPath("$.length()").value(4));
        mvc.perform(put(first + "/skip").contentType("application/json").content("{\"skipped\":false}"))
            .andExpect(status().isNoContent());
        mvc.perform(delete("/api/schedule/weekly/" + rows.get(0).get("seriesId").asLong() + "?from=2027-01-04"))
            .andExpect(status().isNoContent());
        mvc.perform(get(next)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/schedule?start=2027-01-11")).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void planningAndLoggingArePrivateAndLinked(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity())
            .defaultRequest(get("/").with(user("weekly")).with(csrf())).build();
        String routine = """
            {"name":"Push","sets":[{"exercise":"Press","reps":5,"weightKg":40}]}
            """;
        String location = mvc.perform(post("/api/routines").contentType("application/json").content(routine))
            .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        String id = location.substring(location.lastIndexOf('/') + 1);
        String body = "{\"routineId\":" + id + ",\"date\":\"2027-01-03\"}";
        String week = "/api/schedule?start=2026-12-28";
        mvc.perform(post("/api/schedule").with(user("guest")).contentType("application/json").content(body))
            .andExpect(status().isNotFound());
        mvc.perform(post("/api/schedule").contentType("application/json").content(body))
            .andExpect(status().isCreated());
        mvc.perform(delete(location)).andExpect(status().isNoContent());
        mvc.perform(get(week).with(user("guest"))).andExpect(jsonPath("$").isEmpty());
        String json = mvc.perform(get(week)).andExpect(jsonPath("$[0].sets[0].reps").value(5))
            .andReturn().getResponse().getContentAsString();
        long plan = new tools.jackson.databind.ObjectMapper().readTree(json).get(0).get("id").asLong();
        String path = "/api/schedule/" + plan;
        mvc.perform(put(path).contentType("application/json").content("{\"date\":\"2027-01-04\"}"))
            .andExpect(status().isOk());
        mvc.perform(get(week)).andExpect(jsonPath("$").isEmpty());
        String log = "/api/workouts?scheduleId=" + plan;
        String workout = routine.replace("{\"name\"", "{\"date\":\"2027-01-04\",\"name\"");
        mvc.perform(post(log).with(user("guest")).contentType("application/json").content(workout))
            .andExpect(status().isNotFound());
        String saved = mvc.perform(post(log).contentType("application/json").content(workout))
            .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        mvc.perform(get(saved)).andExpect(jsonPath("$.scheduleId").value((int) plan));
        mvc.perform(post(log).contentType("application/json").content(workout)).andExpect(status().isConflict());
        mvc.perform(delete(path)).andExpect(status().isConflict());
        mvc.perform(delete(saved)).andExpect(status().isNoContent());
        mvc.perform(delete(path)).andExpect(status().isNoContent());
    }

    @Test
    void routinesArePrivateAndSeparateFromHistory(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity())
            .defaultRequest(get("/").with(user("planner")).with(csrf())).build();
        String body = """
            {"name":"Pull","sets":[{"exercise":"Row","reps":10,"weightKg":20},
                                    {"exercise":"Curl","reps":8,"weightKg":7.5}]}
            """;
        String path = "/api/routines";
        String location = mvc.perform(post(path).contentType("application/json").content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        mvc.perform(get(path)).andExpect(jsonPath("$[0].sets[1].exercise").value("Curl"));
        mvc.perform(get("/api/workouts")).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get(path).with(user("other"))).andExpect(jsonPath("$").isEmpty());
        mvc.perform(delete(location).with(user("other"))).andExpect(status().isNotFound());
        mvc.perform(delete(location)).andExpect(status().isNoContent());
        mvc.perform(get(path)).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void logsAndCorrectsWorkout(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity())
            .defaultRequest(get("/").with(user("alice")).with(csrf())).build();
        String path = "/api/workouts";
        String body = """
            {"name":"Leg day","date":"2026-12-30",
             "sets":[{"exercise":"Squat","reps":8,"weightKg":60}]}
            """;
        mvc.perform(post(path).contentType("application/json").content(body.replace(":8", ":0")))
            .andExpect(status().isBadRequest());
        String location = mvc.perform(post(path).contentType("application/json").content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        mvc.perform(get(path)).andExpect(jsonPath("$[0].name").value("Leg day"));
        mvc.perform(put(location).contentType("application/json").content(body.replace(":8", ":9")))
            .andExpect(status().isOk());
        mvc.perform(get(location)).andExpect(jsonPath("$.sets[0].reps").value(9));
        mvc.perform(get(path).with(user("bob"))).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get(location).with(user("bob"))).andExpect(status().isNotFound());
        mvc.perform(put(location).with(user("bob")).contentType("application/json").content(body))
            .andExpect(status().isNotFound());
        mvc.perform(delete(location).with(user("bob"))).andExpect(status().isNotFound());
        mvc.perform(delete(location)).andExpect(status().isNoContent());
        mvc.perform(get(location)).andExpect(status().isNotFound());
    }

    @Test
    void authenticates(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity()).build();
        mvc.perform(get("/api/workouts")).andExpect(status().isUnauthorized());
        String credentials = """
            {"username":"tester","password":"testpass123"}
            """;
        mvc.perform(post("/api/register").with(csrf()).contentType("application/json").content(credentials))
            .andExpect(status().isCreated());
        mvc.perform(post("/api/register").with(csrf()).contentType("application/json").content(credentials))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/login").with(csrf()).param("username","tester").param("password","testpass123"))
            .andExpect(status().isNoContent());
    }
}
