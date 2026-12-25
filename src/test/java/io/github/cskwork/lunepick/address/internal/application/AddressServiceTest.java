package io.github.cskwork.lunepick.address.internal.application;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.cskwork.lunepick.address.AddressApi.Address;
import io.github.cskwork.lunepick.shared.ApiException;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class AddressServiceTest {
    AddressStore store = mock(AddressStore.class);
    AddressService service = new AddressService(store);
    CreateAddress request =
            new CreateAddress(" 수령인 ", " 01012345678 ", " 01234 ", " 서울 ", " ", false);

    @Test
    void requestNormalizesAllFieldsAndFirstAddressBecomesDefaultUnderLock() {
        assertThat(request.recipientName()).isEqualTo("수령인");
        assertThat(request.phone()).isEqualTo("010-1234-5678");
        assertThat(request.zipcode()).isEqualTo("01234");
        assertThat(request.addressMain()).isEqualTo("서울");
        assertThat(request.addressDetail()).isNull();
        service.create(1, request);
        var order = inOrder(store);
        order.verify(store).lockMember(1);
        order.verify(store).hasAddresses(1);
        order.verify(store).clearDefault(1);
        order.verify(store).create(1, request, true);
    }

    @Test
    void laterNonDefaultAddressPreservesDefault() {
        when(store.hasAddresses(1)).thenReturn(true);
        service.create(1, request);
        verify(store, never()).clearDefault(1);
        verify(store).create(1, request, false);
    }

    @Test
    void explicitDefaultClearsPriorDefault() {
        var defaultRequest = new CreateAddress("이름", "01012345678", "12345", "주소", "상세", true);
        service.create(1, defaultRequest);
        verify(store).clearDefault(1);
        verify(store).create(1, defaultRequest, true);
    }

    @Test
    void updateCanMoveTheDefaultButNeverLeaveTheMemberWithoutOne() {
        var current = new Address(3, "이름", "010-1234-5678", "12345", "주소", null, true);
        when(store.owned(1, 3)).thenReturn(Optional.of(current));
        service.update(1, 3, request);
        verify(store).update(1, 3, request, true);
        verify(store, never()).clearDefault(1);

        var other = new Address(4, "이름", "010-1234-5678", "12345", "주소", null, false);
        when(store.owned(1, 4)).thenReturn(Optional.of(other));
        var makeDefault = new CreateAddress("이름", "01012345678", "12345", "주소", null, true);
        service.update(1, 4, makeDefault);
        var order = inOrder(store);
        order.verify(store).clearDefault(1);
        order.verify(store).update(1, 4, makeDefault, true);
    }

    @Test
    void deletingTheDefaultPromotesTheOldestAddress() {
        when(store.owned(1, 3))
                .thenReturn(
                        Optional.of(
                                new Address(3, "이름", "010-1234-5678", "12345", "주소", null, false)));
        service.delete(1, 3);
        verify(store, never()).promoteOldest(1);
        when(store.owned(1, 4))
                .thenReturn(
                        Optional.of(
                                new Address(4, "이름", "010-1234-5678", "12345", "주소", null, true)));
        service.delete(1, 4);
        verify(store).promoteOldest(1);
        assertThatThrownBy(() -> service.delete(2, 4)).isInstanceOf(ApiException.class);
        verify(store, never()).delete(2, 4);
    }

    @Test
    void readsAreScopedAndMissingOwnerReturns404() {
        var address = new Address(3, "이름", "010-1234-5678", "12345", "주소", null, true);
        when(store.list(1)).thenReturn(List.of(address));
        when(store.owned(1, 3)).thenReturn(Optional.of(address));
        assertThat(service.list(1)).containsExactly(address);
        assertThat(service.owned(1, 3)).isEqualTo(address);
        when(store.owned(2, 3)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.owned(2, 3))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        e -> {
                            assertThat(e.status()).isEqualTo(404);
                            assertThat(e.code()).isEqualTo("ADDRESS_NOT_FOUND");
                        });
    }
}
