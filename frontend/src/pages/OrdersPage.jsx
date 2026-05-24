import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";
import { Loader2, ScrollText, MapPin, Clock, ChevronLeft } from "lucide-react";
import { Button } from "../components/ui/button";

const STATUS_LABELS = {
    pending: { text: "قيد التحضير", color: "bg-yellow-100 text-yellow-800 border-yellow-200" },
    confirmed: { text: "مؤكد", color: "bg-blue-100 text-blue-800 border-blue-200" },
    ready: { text: "جاهز", color: "bg-green-100 text-green-800 border-green-200" },
    completed: { text: "مكتمل", color: "bg-gray-100 text-gray-800 border-gray-200" },
};

function formatDate(iso) {
    try {
        const d = new Date(iso);
        return d.toLocaleString("ar-MA", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

export default function OrdersPage() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        (async () => {
            try {
                const { data } = await api.get("/orders");
                setOrders(data);
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    return (
        <div className="container mx-auto px-4 md:px-8 py-8 md:py-12 max-w-4xl">
            <div className="mb-8 flex items-center gap-4">
                <button
                    onClick={() => navigate(-1)}
                    className="h-10 w-10 rounded-full bg-orange-50 hover:bg-orange-100 flex items-center justify-center transition-colors"
                    aria-label="رجوع"
                >
                    <ChevronLeft className="h-5 w-5 rotate-180 text-snacky-orange" />
                </button>
                <div>
                    <h1 className="text-3xl sm:text-4xl font-black text-foreground">طلباتي</h1>
                    <p className="text-muted-foreground mt-1">سجل جميع طلباتك</p>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
                </div>
            ) : orders.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-orange-100">
                    <div className="h-20 w-20 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-4">
                        <ScrollText className="h-10 w-10 text-snacky-orange" strokeWidth={1.5} />
                    </div>
                    <p className="text-muted-foreground font-bold mb-4">ما عندك حتى طلب</p>
                    <Button
                        onClick={() => navigate("/")}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold px-8 h-11"
                    >
                        تصفح القائمة
                    </Button>
                </div>
            ) : (
                <div className="space-y-4" data-testid="orders-list">
                    {orders.map((order) => {
                        const status = STATUS_LABELS[order.status] || STATUS_LABELS.pending;
                        return (
                            <div
                                key={order.id}
                                data-testid={`order-${order.id}`}
                                className="bg-white rounded-2xl p-5 border border-orange-100 snacky-card-shadow"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                                    <div>
                                        <div className="text-xs text-muted-foreground">رقم الطلب</div>
                                        <div className="font-black text-lg" dir="ltr">
                                            #{order.id.slice(0, 8).toUpperCase()}
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-1">
                                            {formatDate(order.created_at)}
                                        </div>
                                    </div>
                                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${status.color}`}>
                                        {status.text}
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-4 text-sm mb-4">
                                    <div className="flex items-center gap-1.5">
                                        <MapPin className="h-4 w-4 text-snacky-orange" />
                                        <span>{order.pickup_location}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Clock className="h-4 w-4 text-snacky-orange" />
                                        <span dir="ltr">{order.pickup_time}</span>
                                    </div>
                                </div>

                                <div className="border-t border-orange-100 pt-4 space-y-1">
                                    {order.items.map((it, i) => (
                                        <div key={i} className="flex justify-between text-sm">
                                            <span>
                                                {it.name}
                                                {it.sauce && (
                                                    <span className="text-xs text-snacky-orange font-bold mr-1">
                                                        ({it.sauce})
                                                    </span>
                                                )}{" "}
                                                <span className="text-muted-foreground">× {it.quantity}</span>
                                            </span>
                                            <span className="font-bold">{(it.price * it.quantity).toFixed(0)} درهم</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex items-baseline justify-between border-t border-orange-100 pt-3 mt-3">
                                    <span className="font-bold">المجموع</span>
                                    <span className="font-black text-xl text-snacky-red">
                                        {order.total.toFixed(0)} <span className="text-sm">درهم</span>
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
