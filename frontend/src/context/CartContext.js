import { createContext, useContext, useEffect, useState, useCallback } from "react";

const CartContext = createContext(null);
const STORAGE_KEY = "snacky_cart";

// Each cart line is identified by product_id + sauce (so same product with different sauces are separate lines)
function lineKey(productId, sauce) {
    return `${productId}::${sauce || ""}`;
}

export function CartProvider({ children }) {
    const [items, setItems] = useState(() => {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });
    const [bumpKey, setBumpKey] = useState(0);

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }, [items]);

    const addItem = useCallback((product, qty = 1, sauce = null) => {
        setItems((prev) => {
            const key = lineKey(product.id, sauce);
            const existing = prev.find((p) => lineKey(p.product_id, p.sauce) === key);
            if (existing) {
                return prev.map((p) =>
                    lineKey(p.product_id, p.sauce) === key
                        ? { ...p, quantity: p.quantity + qty }
                        : p
                );
            }
            return [
                ...prev,
                {
                    product_id: product.id,
                    name: product.name,
                    price: product.price,
                    quantity: qty,
                    image_url: product.image_url,
                    sauce: sauce || null,
                },
            ];
        });
        setBumpKey((k) => k + 1);
    }, []);

    const updateQuantity = useCallback((productId, sauce, qty) => {
        const key = lineKey(productId, sauce);
        setItems((prev) =>
            prev
                .map((p) =>
                    lineKey(p.product_id, p.sauce) === key ? { ...p, quantity: qty } : p
                )
                .filter((p) => p.quantity > 0)
        );
    }, []);

    const removeItem = useCallback((productId, sauce) => {
        const key = lineKey(productId, sauce);
        setItems((prev) => prev.filter((p) => lineKey(p.product_id, p.sauce) !== key));
    }, []);

    const clear = useCallback(() => setItems([]), []);

    const totalCount = items.reduce((s, i) => s + i.quantity, 0);
    const totalPrice = items.reduce((s, i) => s + i.price * i.quantity, 0);

    return (
        <CartContext.Provider
            value={{
                items,
                addItem,
                updateQuantity,
                removeItem,
                clear,
                totalCount,
                totalPrice,
                bumpKey,
                lineKey,
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error("useCart must be used within CartProvider");
    return ctx;
}
