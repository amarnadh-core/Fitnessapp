package com.example.fitnessback;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class FitnessbackApplication {

	public static void main(String[] args) {
		if (args.length == 1 && "--check-atlas".equals(args[0])) {
			System.exit(AtlasCheck.run());
			return;
		}
		SpringApplication.run(FitnessbackApplication.class, args);
	}

}
