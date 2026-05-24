import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Minus, Plus, ShoppingBag, Flame } from "lucide-react";

export default function SauceDialog({ product, open, onOpenChange, onConfirm }) {
    const [sauce, setSauce] = useState("");
    const [qty, setQty] = useState(1);

    useEffect(() => {
        if (open) {
            setSauce("");
            setQty(1);
        }
    }, [open]);

    if (!product) return null;

    const handleConfirm = () => {
        if (!sauce) return;
        onConfirm({ product, sauce, qty });
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                data-testid="sauce-dialog"
                className="sm:max-w-md rounded-3xl border-2 border-orange-100 p-0 overflow-hidden"
                dir="rtl"
            >
                <div className="relative h-40 overflow-hidden">
                    <img
                        src={product.image_url}
                        alt={product.name}
                        className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <div className="absolute bottom-3 right-4 text-white">
                        <DialogTitle className="text-2xl font-black drop-shadow">
                            {product.name}
                        </DialogTitle>
                        <div className="text-snacky-yellow font-bold mt-0.5">
                            {product.price} درهم
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-5">
                    <DialogHeader className="text-right">
                        <DialogDescription className="text-base font-bold text-foreground flex items-center gap-2 text-right">
                            <Flame className="h-4 w-4 text-snacky-red" />
                            إختار الصوص (إجباري)
                        </DialogDescription>
                    </DialogHeader>

                    <div
                        data-testid="sauce-options"
                        className="grid grid-cols-2 gap-2"
                    >
                        {product.sauces?.map((s) => (
                            <button
                                key={s}
                                data-testid={`sauce-${s}`}
                                onClick={() => setSauce(s)}
                                className={`rounded-2xl border-2 px-3 py-3 text-sm font-bold transition-all text-right ${
                                    sauce === s
                                        ? "border-snacky-orange bg-orange-50 text-snacky-orange shadow-sm"
                                        : "border-orange-100 hover:border-snacky-orange/40 bg-white"
                                }`}
                            >
                                {s}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center justify-between bg-orange-50 rounded-2xl p-3">
                        <span className="font-bold text-sm">العدد</span>
                        <div className="flex items-center bg-white rounded-full p-1 gap-1 shadow-sm">
                            <button
                                data-testid="sauce-qty-decrease"
                                onClick={() => setQty(Math.max(1, qty - 1))}
                                className="h-9 w-9 rounded-full hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                aria-label="نقصان"
                            >
                                <Minus className="h-4 w-4" strokeWidth={3} />
                            </button>
                            <span
                                data-testid="sauce-qty-value"
                                className="font-extrabold text-lg min-w-[28px] text-center"
                            >
                                {qty}
                            </span>
                            <button
                                data-testid="sauce-qty-increase"
                                onClick={() => setQty(qty + 1)}
                                className="h-9 w-9 rounded-full hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                aria-label="زيادة"
                            >
                                <Plus className="h-4 w-4" strokeWidth={3} />
                            </button>
                        </div>
                    </div>

                    <Button
                        data-testid="sauce-confirm-btn"
                        onClick={handleConfirm}
                        disabled={!sauce}
                        className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-lg active:scale-95"
                    >
                        <ShoppingBag className="h-4 w-4 ml-2" />
                        أضف للسلة · {(product.price * qty).toFixed(0)} درهم
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
