package com.orderflow.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class UserLoginDto {
    @NotBlank
    private String email;
    @NotBlank
    private String password;
}
