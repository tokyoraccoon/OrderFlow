package com.orderflow.controller;

import com.orderflow.dto.UserLoginDto;
import com.orderflow.dto.UserRegistrationDto;
import com.orderflow.dto.UserResponse;
import com.orderflow.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {
    private final UserService userService;

    @PostMapping("/register")
    public ResponseEntity<UserResponse> register(@Valid @RequestBody UserRegistrationDto dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.register(dto));
    }

    @PostMapping("/login")
    public ResponseEntity<UserResponse> login(@Valid @RequestBody UserLoginDto dto) {
        return ResponseEntity.ok(userService.login(dto));
    }

    @GetMapping("/profile")
    public ResponseEntity<UserResponse> getProfile(@RequestParam UUID userId) {
        return ResponseEntity.ok(userService.getProfile(userId));
    }
}
