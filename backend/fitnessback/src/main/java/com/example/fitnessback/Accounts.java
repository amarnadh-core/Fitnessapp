package com.example.fitnessback;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.Map;

import static org.springframework.http.HttpStatus.*;

@Entity
class Account {
    @jakarta.persistence.Version
    Long version;

    @Id
    String username;
    String passwordHash;
    String deviceHash;
}

interface Accounts extends JpaRepository<Account, String> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select a from Account a where a.username = ?1")
    java.util.Optional<Account> lockByUsername(String username);
}

@Configuration
class LoginConfig {
    @Bean
    UserDetailsService users(Accounts accounts) {
        return name -> accounts.findById(name)
            .filter(account -> account.deviceHash == null)
            .map(account -> User.withUsername(account.username).password(account.passwordHash)
                .roles("USER").build())
            .orElseThrow(() -> new UsernameNotFoundException("Unknown user"));
    }

    @Bean
    BCryptPasswordEncoder encoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    org.springframework.security.core.session.SessionRegistry sessionRegistry() {
        return new org.springframework.security.core.session.SessionRegistryImpl();
    }

    @Bean
    org.springframework.security.web.session.HttpSessionEventPublisher sessionEvents() {
        return new org.springframework.security.web.session.HttpSessionEventPublisher();
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, org.springframework.security.core.session.SessionRegistry registry,
                                 @org.springframework.beans.factory.annotation.Value("${fitness.password-login:false}") boolean passwords) throws Exception {
        if (passwords) {
            http.formLogin(form -> form.loginProcessingUrl("/api/login")
                .successHandler((request, response, user) -> response.setStatus(204))
                .failureHandler((request, response, error) -> response.setStatus(401)));
        }
        return http.authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/index.html", "/app.js", "/planner.js", "/training.js",
                    "/api/session", "/api/register", "/api/guest", "/error",
                    "/mobile", "/_expo/**", "/assets/**").permitAll()
                .anyRequest().authenticated())
            .sessionManagement(session -> session.maximumSessions(-1).sessionRegistry(registry)
                .expiredSessionStrategy(event -> event.getResponse().setStatus(401)))
            .logout(logout -> logout.logoutUrl("/api/logout")
                .deleteCookies("fitness-device")
                .logoutSuccessHandler((request, response, user) -> response.setStatus(204)))
            .exceptionHandling(errors -> errors.authenticationEntryPoint(
                (request, response, error) -> response.setStatus(401)))
            .build();
    }
}

@RestController
class AccountController {
    @org.springframework.beans.factory.annotation.Value("${fitness.password-login:false}")
    private boolean passwords;
    private final Accounts accounts;
    private final BCryptPasswordEncoder encoder;

    AccountController(Accounts accounts, BCryptPasswordEncoder encoder) {
        this.accounts = accounts;
        this.encoder = encoder;
    }

    record Registration(@NotNull @Pattern(regexp = "[a-zA-Z0-9_]{3,32}") String username,
                        @NotNull @Size(min = 8, max = 72) String password) {}

    @GetMapping("/api/session")
    Map<String, String> session(Principal user, CsrfToken token) {
        return Map.of("username", user == null ? "" : user.getName(), "token", token.getToken(),
            "mode", passwords ? "password" : "guest");
    }

    @PostMapping("/api/register")
    @ResponseStatus(CREATED)
    void register(@Valid @RequestBody Registration input) {
        if (!passwords) throw new ResponseStatusException(NOT_FOUND);
        if (input.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(BAD_REQUEST);
        }
        Account account = new Account();
        account.username = input.username();
        account.passwordHash = encoder.encode(input.password());
        try {
            accounts.saveAndFlush(account);
        } catch (DataIntegrityViolationException duplicate) {
            throw new ResponseStatusException(CONFLICT);
        }
    }
}
