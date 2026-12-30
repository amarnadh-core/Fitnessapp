package com.example.fitnessback;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.Duration;
import java.util.UUID;
import static org.springframework.http.HttpStatus.*;

@RestController
@ConditionalOnProperty(name="fitness.password-login", havingValue="false", matchIfMissing=true)
class GuestController {
    private final Accounts accounts;
    private final BCryptPasswordEncoder encoder;
    private final SessionRegistry registry;
    private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    GuestController(Accounts accounts, BCryptPasswordEncoder encoder, SessionRegistry registry) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.registry = registry;
    }

    record Guest(@Pattern(regexp="[a-zA-Z0-9_]{3,32}") String username) {}

    @PostMapping("/api/guest")
    @ResponseStatus(NO_CONTENT)
    void enter(@Valid @RequestBody Guest input, Principal principal,
               @CookieValue(value="fitness-device", required=false) String cookie,
               HttpServletRequest request, HttpServletResponse response) {
        if (principal != null) throw new ResponseStatusException(CONFLICT);
        if (input.username() == null) {
            // Only the original browser can restore this profile. A name is never a credential.
            if (cookie == null || !cookie.matches("[a-zA-Z0-9_]{3,32}[.][0-9a-f-]{36}"))
                throw new ResponseStatusException(NOT_FOUND);
            String[] parts = cookie.split("[.]");
            var account = accounts.findById(parts[0]).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
            if (account.deviceHash == null || !encoder.matches(parts[1],account.deviceHash))
                throw new ResponseStatusException(NOT_FOUND);
            attach(account.username,request,response);
            return;
        }
        var account = new Account();
        account.username = input.username();
        String secret = UUID.randomUUID().toString();
        account.deviceHash = encoder.encode(secret);
        try {
            accounts.saveAndFlush(account);
        } catch (DataIntegrityViolationException duplicate) {
            throw new ResponseStatusException(CONFLICT);
        }
        var device = ResponseCookie.from("fitness-device",account.username+"."+secret)
            .path("/").secure(request.isSecure()).httpOnly(true).sameSite("Strict")
            .maxAge(Duration.ofDays(90)).build();
        response.addHeader("Set-Cookie",device.toString());
        attach(account.username,request,response);
    }

    private void attach(String name, HttpServletRequest request, HttpServletResponse response) {
        var user = User.withUsername(name).password("").roles("USER").build();
        var auth = UsernamePasswordAuthenticationToken.authenticated(user,null,user.getAuthorities());
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        request.getSession();
        request.changeSessionId();
        new HttpSessionCsrfTokenRepository().saveToken(null, request, response);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        registry.registerNewSession(request.getSession().getId(),user);
    }
}
