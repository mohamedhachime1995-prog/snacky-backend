import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useLocation as useGeoLocation } from "../context/LocationContext";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "../components/ui/select";
import { Minus, Plus, Trash2, MapPin, Clock, ArrowRight, ShoppingBag, Loader2, CheckCircle2 } from "lucide-react";
import api, { formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import {
    Dialog, DialogContent, DialogTitle, DialogDescription,
} from "../components/ui/dialog";

function pad(n) {
    return String(n).padStart(2, "0");
}

function fmtHHMM(date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Build pickup time slots:
 * - first slot = now + 10 minutes, rounded up to next 5-min mark
 * - step = 5 minutes
 * - until 10 hours ahead of "now"
 */
function buildTimeSlots(now) {
    const slots = [];
    const start = new Date(now.getTime() + 10 * 60 * 1000);
    // round up to next multiple of 5 minutes
    const m = start.getMinutes();
    const rem = m % 5;
    if (rem !== 0) {
        start.setMinutes(m + (5 - rem));
    }
    start.setSeconds(0, 0);

    const end = new Date(now.getTime() + 10 * 60 * 60 * 1000);
    const cursor = new Date(start);
    let safety = 0;
    while (cursor <= end && safety < 200) {
        slots.push(fmtHHMM(cursor));
        cursor.setMinutes(cursor.getMinutes() + 5);
        safety++;
    }
    return slots;
}

export default function CartPage() {
    const { items, updateQuantity, removeItem, totalPrice, totalCount, clear } = useCart();
    const { coords } = useGeoLocation();
    const navigate = useNavigate();

    const [locations, setLocations] = useState([]);
    const [pickupLocation, setPickupLocation] = useState("");
    const [pickupTime, setPickupTime] = useState("");
    const [notes, setNotes] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const [confirmedOrder, setConfirmedOrder] = useState(null);

    // Refresh "now" every 30s so time slots stay accurate
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 30 * 1000);
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        api.get("/pickup-locations").then(({ data }) => setLocations(data)).catch(() => {});
    }, []);

    const timeSlots = useMemo(() => buildTimeSlots(now), [now]);

    // If the previously-selected pickupTime is no longer in the slot list (passed already), clear it
    useEffect(() => {
        if (pickupTime && !timeSlots.includes(pickupTime)) {
            setPickupTime("");
        }
    }, [timeSlots, pickupTime]);

    const handleSubmit = async () => {
        if (items.length === 0) return;
        if (!pickupLocation) {
            toast.error("اختر نقطة الاستلام أولاً");
            return;
        }
        if (!pickupTime) {
            toast.error("اختر وقت الاستلام أولاً");
            return;
        }
        setSubmitting(true);
        try {
            const { data } = await api.post("/orders", {
                items,
                pickup_location: pickupLocation,
                pickup_time: pickupTime,
                notes,
                user_lat: coords?.lat ?? null,
                user_lon: coords?.lon ?? null,
            });
            clear();
            // Show centered confirmation modal (one-time, not persisted)
            setConfirmedOrder(data);
        } catch (err) {
            const detail = err.response?.data?.detail;
            // Handle out-of-stock specifically (409)
            if (err.response?.status === 409 && detail && detail.code === "OUT_OF_STOCK") {
                toast.error(detail.message || "بعض المنتوجات نفذت من المخزون. المرجو مراجعة السلة", {
                    description: Array.isArray(detail.items) ? detail.items.join("، ") : undefined,
                    duration: 8000,
                });
            } else {
                toast.error(formatApiErrorDetail(detail) || "فشل تأكيد الطلب");
            }
        } finally {
            setSubmitting(false);
        }
    };

    const closeConfirmModal = () => {
        setConfirmedOrder(null);
        navigate("/");
    };

    const confirmModal = (
        <Dialog open={!!confirmedOrder} onOpenChange={(o) => !o && closeConfirmModal()}>
            <DialogContent
                dir="rtl"
                data-testid="order-success-modal"
                className="sm:max-w-md rounded-3xl text-center p-6 sm:p-8"
            >
                <div className="relative mx-auto mb-3">
                    <div className="absolute inset-0 rounded-full bg-green-500/20 animate-ping" />
                    <div className="relative h-20 w-20 rounded-full bg-gradient-to-br from-green-400 to-green-600 flex items-center justify-center shadow-lg shadow-green-500/30 mx-auto">
                        <CheckCircle2 className="h-11 w-11 text-white" strokeWidth={2.5} />
                    </div>
                </div>
                <DialogTitle className="text-2xl sm:text-3xl font-black text-center">
                    تم تأكيد طلبك
                </DialogTitle>
                <DialogDescription className="text-center text-sm sm:text-base leading-relaxed text-muted-foreground mt-2">
                    توصّلنا بطلبك وحنا دابا غادي نخدمو عليه. غادي نتواصلو معاك فأقرب وقت.
                </DialogDescription>
                {confirmedOrder?.id && (
                    <div
                        data-testid="order-success-id"
                        className="mt-3 mx-auto inline-flex items-center gap-2 bg-orange-50 border-2 border-orange-200 rounded-full px-4 py-1.5 text-snacky-orange-dark font-bold text-sm"
                    >
                        <span>رقم طلبك:</span>
                        <span dir="ltr" className="font-black">
                            #{confirmedOrder.id.slice(0, 8).toUpperCase()}
                        </span>
                    </div>
                )}
                <Button
                    data-testid="order-success-close"
                    onClick={closeConfirmModal}
                    className="mt-6 w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-md active:scale-95 transition-all"
                >
                    فهمت
                </Button>
            </DialogContent>
        </Dialog>
    );

    if (items.length === 0) {
        return (
            <div className="container mx-auto px-4 py-16 max-w-xl text-center">
                {confirmModal}
                <div className="bg-white rounded-3xl p-12 shadow-md border border-orange-100">
                    <div className="h-24 w-24 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-6">
                        <ShoppingBag className="h-12 w-12 text-snacky-orange" strokeWidth={1.5} />
                    </div>
                    <h2 className="text-2xl font-black mb-2">السلة فارغة</h2>
                    <p className="text-muted-foreground mb-6">ما زال ما اخترتي شي حاجة. شد جوع وارجع للقائمة!</p>
                    <Button
                        data-testid="back-to-menu-btn"
                        onClick={() => navigate("/")}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-12 px-8"
                    >
                        تصفح القائمة
                        <ArrowRight className="h-4 w-4 mr-2 rotate-180" />
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 md:px-8 py-8 md:py-12 max-w-5xl">
            {confirmModal}
            <div className="mb-8">
                <h1 className="text-3xl sm:text-4xl font-black text-foreground">سلتك</h1>
                <p className="text-muted-foreground mt-1">
                    لديك <span data-testid="cart-total-count" className="font-bold text-snacky-orange">{totalCount}</span> منتج
                </p>
            </div>

            <div className="grid lg:grid-cols-3 gap-8">
                {/* Items */}
                <div className="lg:col-span-2 space-y-4" data-testid="cart-items-list">
                    {items.map((item) => {
                        const itemKey = `${item.product_id}::${item.sauce || ""}`;
                        return (
                            <div
                                key={itemKey}
                                data-testid={`cart-item-${itemKey}`}
                                className="bg-white rounded-2xl p-4 sm:p-5 border border-orange-100 flex gap-4 snacky-card-shadow"
                            >
                                <img
                                    src={item.image_url}
                                    alt={item.name}
                                    className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl object-cover flex-shrink-0"
                                />
                                <div className="flex-1 flex flex-col min-w-0">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h3 className="font-extrabold text-lg leading-tight">{item.name}</h3>
                                            {item.sauce && (
                                                <div className="text-xs font-bold text-snacky-orange mt-0.5 inline-flex items-center gap-1 bg-orange-50 px-2 py-0.5 rounded-full">
                                                    {item.sauce}
                                                </div>
                                            )}
                                        </div>
                                        <button
                                            data-testid={`cart-item-remove-${itemKey}`}
                                            onClick={() => removeItem(item.product_id, item.sauce)}
                                            className="text-snacky-red hover:bg-red-50 p-2 rounded-full transition-colors flex-shrink-0"
                                            aria-label="حذف"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="text-sm text-snacky-red font-bold mt-1">
                                        {item.price} درهم
                                    </div>
                                    <div className="mt-auto flex items-center justify-between pt-3">
                                        <div className="flex items-center bg-orange-50 rounded-full p-1 gap-1">
                                            <button
                                                data-testid={`cart-decrease-${itemKey}`}
                                                onClick={() =>
                                                    updateQuantity(item.product_id, item.sauce, item.quantity - 1)
                                                }
                                                className="h-8 w-8 rounded-full bg-white shadow-sm hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                                aria-label="نقصان"
                                            >
                                                <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                                            </button>
                                            <span
                                                data-testid={`cart-quantity-${itemKey}`}
                                                className="font-extrabold text-base min-w-[24px] text-center"
                                            >
                                                {item.quantity}
                                            </span>
                                            <button
                                                data-testid={`cart-increase-${itemKey}`}
                                                onClick={() =>
                                                    updateQuantity(item.product_id, item.sauce, item.quantity + 1)
                                                }
                                                className="h-8 w-8 rounded-full bg-white shadow-sm hover:bg-snacky-orange hover:text-white transition-colors flex items-center justify-center"
                                                aria-label="زيادة"
                                            >
                                                <Plus className="h-3.5 w-3.5" strokeWidth={3} />
                                            </button>
                                        </div>
                                        <div className="font-black text-lg text-foreground">
                                            {(item.price * item.quantity).toFixed(0)} درهم
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Summary */}
                <div className="lg:col-span-1">
                    <div className="bg-white rounded-3xl p-6 border-2 border-orange-100 snacky-card-shadow sticky top-24 space-y-5">
                        <h2 className="text-xl font-black">تفاصيل الطلب</h2>

                        <div>
                            <Label className="text-sm font-bold mb-2 flex items-center gap-1.5">
                                <MapPin className="h-4 w-4 text-snacky-orange" />
                                نقطة الاستلام
                            </Label>
                            <Select value={pickupLocation} onValueChange={setPickupLocation}>
                                <SelectTrigger
                                    data-testid="pickup-location-select"
                                    className="rounded-xl h-12 border-2 text-right"
                                >
                                    <SelectValue placeholder="إختار نقطة الاستلام" />
                                </SelectTrigger>
                                <SelectContent>
                                    {locations.map((loc) => (
                                        <SelectItem key={loc} value={loc} data-testid={`location-${loc}`}>
                                            {loc}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div>
                            <Label className="text-sm font-bold mb-2 flex items-center gap-1.5 flex-wrap">
                                <Clock className="h-4 w-4 text-snacky-orange" />
                                <span>وقت الاستلام</span>
                                <span
                                    data-testid="pickup-time-hint"
                                    className="text-[11px] font-medium text-muted-foreground"
                                >
                                    (الوقت لي بغيتي فيها الطلب ديالك)
                                </span>
                            </Label>
                            <Select value={pickupTime} onValueChange={setPickupTime}>
                                <SelectTrigger
                                    data-testid="pickup-time-select"
                                    className="rounded-xl h-12 border-2 text-right"
                                >
                                    <SelectValue placeholder="إختار الوقت" />
                                </SelectTrigger>
                                <SelectContent className="max-h-72">
                                    {timeSlots.map((t) => (
                                        <SelectItem key={t} value={t} data-testid={`time-${t}`}>
                                            {t}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-[11px] text-muted-foreground mt-1.5">
                                يتحدث أوتوماتيكيا · أول وقت متاح بعد 10 دقايق
                            </p>
                        </div>

                        <div>
                            <Label className="text-sm font-bold mb-2">ملاحظات (إختياري)</Label>
                            <Textarea
                                data-testid="cart-notes"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="مثال: بلا بصلة"
                                className="rounded-xl border-2 min-h-[70px] resize-none"
                            />
                        </div>

                        <div className="border-t border-orange-100 pt-4 space-y-2">
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">المجموع الفرعي</span>
                                <span className="font-bold">{totalPrice.toFixed(0)} درهم</span>
                            </div>
                            <div className="flex justify-between items-baseline">
                                <span className="font-black text-lg">المجموع</span>
                                <div className="font-black text-3xl text-snacky-red">
                                    <span data-testid="cart-total-price">{totalPrice.toFixed(0)}</span>
                                    <span className="text-base mr-1">درهم</span>
                                </div>
                            </div>
                        </div>

                        <Button
                            data-testid="confirm-order-btn"
                            onClick={handleSubmit}
                            disabled={submitting}
                            className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                        >
                            {submitting ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                                <>تأكيد الطلب</>
                            )}
                        </Button>

                        <Button
                            variant="ghost"
                            onClick={() => navigate("/")}
                            className="w-full rounded-full text-snacky-orange hover:bg-orange-50 font-bold"
                        >
                            متابعة التسوق
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
