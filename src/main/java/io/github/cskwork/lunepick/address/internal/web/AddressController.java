package io.github.cskwork.lunepick.address.internal.web;

import io.github.cskwork.lunepick.address.AddressApi.Address;
import io.github.cskwork.lunepick.address.internal.application.*;
import io.github.cskwork.lunepick.shared.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/me/addresses")
public class AddressController {
    private final AddressService addresses;

    public AddressController(AddressService addresses) {
        this.addresses = addresses;
    }

    @GetMapping
    @Operation(summary = "내 배송지 목록", description = "인증 회원의 배송지를 등록 순서로 조회합니다.")
    ApiResponse<List<Address>> list(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.ok(addresses.list(Long.parseLong(jwt.getSubject())));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "배송지 등록", description = "공백과 휴대전화 번호를 정규화하고 최초 배송지를 기본 배송지로 지정합니다.")
    ApiResponse<Address> create(
            @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateAddress request) {
        return ApiResponse.ok(addresses.create(Long.parseLong(jwt.getSubject()), request));
    }

    @PatchMapping("/{addressId:\\d+}")
    @Operation(summary = "배송지 수정", description = "기본 배송지는 다른 배송지를 기본으로 지정할 때만 바뀝니다.")
    ApiResponse<Address> update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long addressId,
            @Valid @RequestBody CreateAddress request) {
        return ApiResponse.ok(
                addresses.update(Long.parseLong(jwt.getSubject()), addressId, request));
    }

    @DeleteMapping("/{addressId:\\d+}")
    @Operation(summary = "배송지 삭제", description = "기본 배송지를 삭제하면 가장 먼저 등록한 배송지가 기본이 됩니다.")
    ApiResponse<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long addressId) {
        addresses.delete(Long.parseLong(jwt.getSubject()), addressId);
        return ApiResponse.ok(null);
    }
}
