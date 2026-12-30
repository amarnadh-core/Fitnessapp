package com.example.fitnessback;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.mock.web.MockHttpSession;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:guest")
class GuestApiTests {
    @Test
    void nameAloneCannotOpenAnExistingAccount(@Autowired WebApplicationContext context) throws Exception {
        var mvc = webAppContextSetup(context).apply(springSecurity()).build();
        String data = "{\"username\":\"guest_01\"}";
        mvc.perform(post("/api/guest").contentType("application/json").content(data))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/login").with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/register").with(csrf()).contentType("application/json")
            .content("{\"username\":\"newuser\",\"password\":\"testpass99\"}")).andExpect(status().isNotFound());
        var created = mvc.perform(post("/api/guest").with(csrf()).contentType("application/json").content(data))
            .andExpect(status().isNoContent()).andReturn();
        var device = created.getResponse().getCookie("fitness-device");
        var session = (MockHttpSession) created.getRequest().getSession(false);
        mvc.perform(get("/api/workouts").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/guest").with(csrf()).contentType("application/json").content(data))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/guest").with(csrf()).contentType("application/json").content("{}"))
            .andExpect(status().isNotFound());
        var restored = mvc.perform(post("/api/guest").with(csrf()).cookie(device)
            .contentType("application/json").content("{}")).andExpect(status().isNoContent()).andReturn();
        mvc.perform(get("/api/session").session((MockHttpSession)restored.getRequest().getSession(false)))
            .andExpect(jsonPath("$.username").value("guest_01"));
    }
}
