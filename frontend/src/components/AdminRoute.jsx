import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Loader2, ShieldOff } from "lucide-react";
import { Button } from "./ui/button";

export default function AdminRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-snacky-orange" />
            </div>
        );
    }
    if (!user) return <Navigate to="/admin/login" replace />;

    if (user.role !== "admin") {
        return (
            <div className="min-h-screen flex items-center justify-center px-4">
                <div
                    data-testid="admin-forbidden"
                    className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-xl border-2 border-red-100"
                >
                    <div className="h-20 w-20 mx-auto rounded-full bg-red-50 flex items-center justify-center mb-5">
                        <ShieldOff className="h-10 w-10 text-snacky-red" />
                    </div>
                    <h2 className="text-2xl font-black mb-2">غير مصرح</h2>
                    <p className="text-muted-foreground mb-5">
                        هذه الصفحة مخصصة للمشرف فقط
                    </p>
                    <div className="flex gap-2 justify-center">
                        <Button
                            onClick={() => (window.location.href = "/admin/login")}
                            className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-11 px-6"
                        >
                            دخول كأدمن
                        </Button>
                        <Button
                            onClick={() => (window.location.href = "/")}
                            variant="outline"
                            className="rounded-full border-2 font-bold h-11 px-6"
                        >
                            الرئيسية
                        </Button>
                    </div>
                </div>
            </div>
        );
    }
    return children;
}
