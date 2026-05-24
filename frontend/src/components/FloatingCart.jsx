import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ShoppingCart } from "lucide-react";
import { useCart } from "../context/CartContext";

export default function FloatingCart() {
    const { totalCount, bumpKey } = useCart();
    const navigate = useNavigate();
    const location = useLocation();
    const [bouncing, setBouncing] = useState(false);

    useEffect(() => {
        if (bumpKey === 0) return;
        setBouncing(true);
        const t = setTimeout(() => setBouncing(false), 1200);
        return () => clearTimeout(t);
    }, [bumpKey]);

    // Hide on cart/checkout pages
    if (["/cart", "/checkout", "/login", "/register"].includes(location.pathname)) {
        return null;
    }

    return (
        <button
            data-testid="floating-cart-btn"
            onClick={() => navigate("/cart")}
            className="fixed bottom-6 right-6 z-50 group"
            aria-label="السلة"
        >
            <div className="relative">
                <div className="h-16 w-16 rounded-full bg-gradient-to-br from-snacky-orange to-snacky-red text-white flex items-center justify-center shadow-2xl shadow-orange-500/40 group-hover:scale-110 active:scale-95 transition-transform">
                    <ShoppingCart className="h-7 w-7" strokeWidth={2.5} />
                </div>
                {totalCount > 0 && (
                    <span
                        data-testid="floating-cart-count"
                        className={`absolute -top-2 -left-2 min-w-[28px] h-7 px-1.5 rounded-full bg-snacky-yellow text-foreground font-black text-sm flex items-center justify-center shadow-lg ring-2 ring-white ${
                            bouncing ? "snacky-pulse-badge" : ""
                        }`}
                    >
                        {totalCount}
                    </span>
                )}
                <span className="absolute inset-0 rounded-full bg-snacky-orange/30 -z-10 animate-ping opacity-60" />
            </div>
        </button>
    );
}
