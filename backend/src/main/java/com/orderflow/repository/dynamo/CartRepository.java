package com.orderflow.repository.dynamo;

import com.orderflow.model.dynamo.CartItem;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;
import software.amazon.awssdk.enhanced.dynamodb.*;
import software.amazon.awssdk.enhanced.dynamodb.model.*;

import java.util.List;
import java.util.stream.Collectors;

@Repository
@RequiredArgsConstructor
@Slf4j
public class CartRepository {
    private final DynamoDbEnhancedClient dynamoDbEnhancedClient;
    private static final String TABLE_NAME = "shopping-cart";

    private DynamoDbTable<CartItem> getTable() {
        return dynamoDbEnhancedClient.table(TABLE_NAME, TableSchema.fromBean(CartItem.class));
    }

    public List<CartItem> getCartItems(String userId) {
        QueryConditional queryConditional = QueryConditional.keyEqualTo(Key.builder().partitionValue(userId).build());
        return getTable().query(queryConditional).items().stream().collect(Collectors.toList());
    }

    public void addItem(CartItem item) {
        getTable().putItem(item);
    }

    public void updateItemQuantity(String userId, String itemId, int quantity) {
        CartItem item = getTable().getItem(Key.builder().partitionValue(userId).sortValue(itemId).build());
        if (item != null) {
            item.setQuantity(quantity);
            getTable().updateItem(item);
        }
    }

    public void removeItem(String userId, String itemId) {
        getTable().deleteItem(Key.builder().partitionValue(userId).sortValue(itemId).build());
    }
}
