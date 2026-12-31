package com.example.fitnessback;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.config.annotation.*;
import java.nio.file.Path;

/** Serve only Expo's production entry point and compiled assets under the API origin. */
@RestController
class MobileWeb implements WebMvcConfigurer {
    private final Path dist;

    MobileWeb(@Value("${fitness.mobile-dist:../../mobile/dist}") String path) {
        dist = Path.of(path).toAbsolutePath().normalize();
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        for (String folder : new String[]{"_expo", "assets"}) {
            var location = dist.resolve(folder).toUri().toString();
            registry.addResourceHandler("/" + folder + "/**")
                .addResourceLocations(location.endsWith("/") ? location : location + "/");
        }
    }

    @GetMapping(value="/mobile", produces=MediaType.TEXT_HTML_VALUE)
    ResponseEntity<Resource> app() {
        var index = new FileSystemResource(dist.resolve("index.html"));
        if (!index.isReadable()) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(index);
    }
}
