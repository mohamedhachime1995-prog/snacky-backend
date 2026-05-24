import { useState } from "react";
import { Button } from "./ui/button";
import { Minus, Plus, ShoppingBag, Flame, PackageX } from "lucide-react";
import { useCart } from "../context/CartContext";
import { toast } from "sonner";
import SauceDialog from "./SauceDialog";

export default function ProductCard({ product, index = 0 }) {
    const [qty, setQty] = useState(1);
    const [sauceOpen, setSauceOpen] = useState(false);
    const { addItem } = useCart();
    const isUnavailable = product.is_available === false;

    const notifyUnavailable = () => {
        toast.error("هاد المنتوج غير متوفر حالياً", {
            description: product.name,
        });
    };

    const handleAddClick = () => {
        if (isUnavailable) {
            notifyUnavailable();
            return;
        }
        if (product.requires_sauce) {
            setSauceOpen(true);
            return;
        }
        addItem(product, qty);
        toast.success(`تمت إضافة ${product.name} إلى السلة`, {
            description: `الكمية: ${qty}`,
        });
        setQty(1);
    };

    const handleSauceConfirm = ({ sauce, qty: sQty }) => {
        addItem(product, sQty, sauce);
        toast.success(`تمت إضافة ${product.name} إلى السلة`, {
            description: `${sauce} · الكمية: ${sQty}`,
        });
    };

    return (
        <>
            <div
                data-testid={`product-card-${product.id}`}
                onClick={isUnavailable ? notifyUnavailable : undefined}
                className={`group bg-white rounded-3xl overflow-hidden border border-orange-100/60 snacky-card-shadow transition-all duration-300 flex flex-col ${
                    isUnavailable
                        ? "opacity-60 grayscale cursor-not-allowed"
                        : "hover:-translate-y-1"
                } snacky-fade-up`}
                style={{ animationDelay: `${index * 60}ms` }}
            >
                <div className="relative h-52 overflow-hidden bg-orange-50">
                    <img
                        src={product.image_url}
                        alt={product.name}
                        loading="lazy"
                        className={`w-full h-full object-cover transition-transform duration-500 ${
                            isUnavailable ? "" : "group-hover:scale-110"
                        }`}
                        onError={(e) => {
                            e.currentTarget.src =
                                "https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=600&q=80";
                        }}
                    />
                    <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-sm rounded-full px-3 py-1 text-xs font-bold text-snacky-orange shadow-md">
                        {product.category}
                    </div>
                    {product.requires_sauce && !isUnavailable && (
                        <div className="absolute top-3 left-3 bg-snacky-red text-white rounded-full px-2.5 py-1 text-[10px] font-bold shadow-md flex items-center gap-1">
                            <Flame className="h-3 w-3" />
                            إختار الصوص
                        </div>
                    )}
                    {isUnavailable && (
                        <div
                            data-testid={`product-out-of-stock-${product.id}`}
                            className="absolute inset-0 bg-black/30 flex items-center justify-center"
                        >
                            <div className="bg-white rounded-full px-4 py-2 shadow-lg flex items-center gap-2 -rotate-6">
                                <PackageX className="h-4 w-4 text-snacky-red" strokeWidth={2.5} />
                                <span className="font-black text-sm text-snacky-red">نفذ المخزون</span>
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-5 flex flex-col gap-3 flex-1">
                    <div>
                        <h3 className="font-extrabold text-lg leading-tight text-foreground">
                            {product.name}
                        </h3>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                            {product.description}
                        </p>
                    </div>

                    <div className="flex items-baseline gap-1 mt-auto">
                        <span
                            data-testid={`product-price-${product.id}`}
                            className="text-2xl font-black text-snacky-red"
                        >
                            {product.price}
                        </span>
                        <span className="text-sm font-bold text-snacky-red/80">درهم</span>
                    </div>

                    {isUnavailable ? (
                        <Button
                            data-testid={`add-to-cart-${product.id}`}
                            onClick={(e) => { e.stopPropagation(); notifyUnavailable(); }}
                            disabled
                            className="w-full rounded-full bg-gray-200 text-gray-500 font-bold h-11 cursor-not-allowed"
                        >
                            <PackageX className="h-4 w-4 ml-1" strokeWidth={2.5} />
                            غير متوفر
                        </Button>
                    ) : product.requires_sauce ? (
                        <Button
                            data-testid={`add-to-cart-${product.id}`}
                            onClick={handleAddClick}
                            className="w-full rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-11 shadow-md hover:shadow-lg transition-all active:scale-95"
                        >
                            <ShoppingBag className="h-4 w-4 ml-1" strokeWidth={2.5} />
                            إختار الصوص وأضف
                        </Button>
                    ) : (
                        <div className="flex items-center justify-between gap-3 pt-1">
                            <div className="flex items-center bg-orange-50 rounded-full p-1 gap-1">
                                <button
                                    data-testid={`qty-decrease-${product.id}`}
                                    onClick={() => setQty(Math.max(1, qty - 1))}
                                    className="h-8 w-8 rounded-full bg-white shadow-sm hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                    aria-label="نقصان"
                                >
                                    <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                                </button>
                                <span
                                    data-testid={`qty-value-${product.id}`}
                                    className="font-extrabold text-base min-w-[20px] text-center"
                                >
                                    {qty}
                                </span>
                                <button
                                    data-testid={`qty-increase-${product.id}`}
                                    onClick={() => setQty(qty + 1)}
                                    className="h-8 w-8 rounded-full bg-white shadow-sm hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                    aria-label="زيادة"
                                >
                                    <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                                </button>
                            </div>

                            <Button
                                data-testid={`add-to-cart-${product.id}`}
                                onClick={handleAddClick}
                                className="flex-1 rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-10 shadow-md hover:shadow-lg transition-all active:scale-95"
                            >
                                <ShoppingBag className="h-4 w-4 ml-1" strokeWidth={2.5} />
                                أضف
                            </Button>
                        </div>
                    )}
                </div>
            </div>

            <SauceDialog
                product={product.requires_sauce ? product : null}
                open={sauceOpen}
                onOpenChange={setSauceOpen}
                onConfirm={handleSauceConfirm}
            />
        </>
    );
}
