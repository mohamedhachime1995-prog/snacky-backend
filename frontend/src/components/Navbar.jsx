import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Button } from "./ui/button";
import { LogOut, ScrollText, UtensilsCrossed, User, Settings } from "lucide-react";
import { AppLogoMark } from "../context/AppSettingsContext";

export default function Navbar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = async () => {
        await logout();
        navigate("/login");
    };

    return (
        <header
            data-testid="navbar"
            className="sticky top-0 z-40 w-full bg-white/85 backdrop-blur-md border-b border-orange-100"
        >
            <div className="container mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-4">
                <Link to="/" data-testid="logo-link" className="flex items-center gap-2 group">
                    <div className="relative group-hover:scale-105 transition-transform">
                        <AppLogoMark
                            fallback={
                                <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-md">
                                    <UtensilsCrossed className="h-5 w-5 text-white" strokeWidth={2.5} />
                                </div>
                            }
                        />
                        <span className="absolute -top-1 -left-1 h-3 w-3 rounded-full bg-snacky-yellow ring-2 ring-white" />
                    </div>
                    <div className="leading-tight">
                        <div className="font-black text-xl text-snacky-orange tracking-tight">Snacky</div>
                        <div className="text-[10px] text-snacky-red font-bold -mt-1">سناكي</div>
                    </div>
                </Link>

                <nav className="flex items-center gap-2 md:gap-3">
                    {user ? (
                        <>
                            {user.role === "admin" && (
                                <Link to="/admin" data-testid="admin-link">
                                    <Button
                                        variant="outline"
                                        className="rounded-full font-bold text-sm h-10 px-3 md:px-4 border-2 border-snacky-orange/40 text-snacky-orange hover:bg-snacky-orange hover:text-white"
                                    >
                                        <Settings className="h-4 w-4 md:ml-1" />
                                        <span className="hidden sm:inline">Admin</span>
                                    </Button>
                                </Link>
                            )}
                            <Link to="/orders" data-testid="orders-link">
                                <Button
                                    variant="ghost"
                                    className="rounded-full font-bold text-sm h-10 px-3 md:px-4 hover:bg-orange-50 hover:text-snacky-orange"
                                >
                                    <ScrollText className="h-4 w-4 ml-1" />
                                    <span className="hidden sm:inline">طلباتي</span>
                                </Button>
                            </Link>
                            <div className="hidden md:flex items-center gap-2 text-sm font-semibold text-foreground px-3 py-1.5 rounded-full bg-orange-50">
                                <User className="h-4 w-4 text-snacky-orange" />
                                <span data-testid="user-name">{user.name}</span>
                            </div>
                            <Button
                                onClick={handleLogout}
                                data-testid="logout-btn"
                                variant="outline"
                                className="rounded-full font-bold border-2 border-snacky-red/40 text-snacky-red hover:bg-snacky-red hover:text-white h-10 px-3 md:px-4"
                            >
                                <LogOut className="h-4 w-4 md:ml-1" />
                                <span className="hidden sm:inline">خروج</span>
                            </Button>
                        </>
                    ) : (
                        <Link to="/login" data-testid="login-link">
                            <Button className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-10 px-5">
                                دخول
                            </Button>
                        </Link>
                    )}
                </nav>
            </div>
        </header>
    );
}
