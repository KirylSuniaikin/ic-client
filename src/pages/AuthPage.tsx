import {useState} from "react";
import { initiateAuth } from "../shared/api/management";
import {useLocation, useNavigate} from "react-router-dom";
import {Alert, Box, Button, CircularProgress, TextField, IconButton} from "@mui/material";
import InputAdornment from '@mui/material/InputAdornment';
import Typography from '@mui/material/Typography';
import ErrorSnackbar from "../shared/components/ErrorSnackbar";
import * as React from "react";
import { Visibility, VisibilityOff } from '@mui/icons-material';
import {useAuth} from "../domains/auth/context/AuthProvider";
import { LtrBoundary } from "../shared/components/LtrBoundary";
import { clearAuthToken, setAuthToken } from "../shared/auth/authToken";
import {jwtDecode} from "jwt-decode";
import {MyTokenPayload, StaffRoles} from "../domains/auth/types";
import {AccountType, readStoredAccountType, storeAccountType} from "../domains/auth/accountType";
import {AccountTypeChooser} from "../domains/auth/components/AccountTypeChooser";
import {AccountTypeHeader} from "../domains/auth/components/AccountTypeHeader";
import {LOGIN_CODE_LENGTH, isCompleteLoginCode, sanitizeLoginCode} from "../domains/auth/loginCode";
const brandRed = "#E44B4C";
const brandRedHover = "#CC4344";
const brandGray = "#f3f3f3";
const brandWhite = "#fff";

export type AuthPageProps = {
    // Skips the chooser step and never touches storage (Kitchen app); the mismatch check still runs.
    fixedAccountType?: AccountType;
};

// A staff app has no chooser to go back to, so there it says whose app this is.
function mismatchText(actualType: AccountType, isStaffApp: boolean): string {
    if (actualType === "PERSONAL") {
        return isStaffApp
            ? "This is a personal account. This app is for workstation accounts only."
            : "This is a personal account. Go back and choose Personal account.";
    }
    return isStaffApp
        ? "This is a workstation account. This app is for personal accounts only."
        : "This is a workstation account. Go back and choose Workstation.";
}

export function AuthPage({fixedAccountType}: AuthPageProps = {}) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [errorSnackBarOpen, setErrorSnackBarOpen] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [chosenType, setChosenType] = useState<AccountType | null>(() =>
        fixedAccountType ? null : readStoredAccountType());
    const [mismatchMessage, setMismatchMessage] = useState('');
    const accountType: AccountType | null = fixedAccountType ?? chosenType;
    // A workstation signs in with its server-generated 6-digit code, not a password. A workstation
    // still on a pre-code password cannot type it here and needs a reset from Account Manager.
    const isWorkstation = accountType === "WORKSTATION";
    const secretReady = isWorkstation ? isCompleteLoginCode(password) : password.length > 0;
    const {login} = useAuth();

    const navigate = useNavigate();
    const location = useLocation();

    // ProtectedRoute passes the FULL location (including `.search`) into state.from when it
    // redirects here -- navigate with both pathname and search, or a Telegram deep link's
    // ?taskCardId=... query string is silently dropped on the way back to /admin.
    const from = location.state?.from;
    const fromPathname = from?.pathname || '/admin';
    const fromSearch = from?.search || '';


    const logoImg = require('../assets/logo.png');

    const handleSelectType = (next: AccountType) => {
        setChosenType(next);
        storeAccountType(next);
    };

    // The stored choice is kept until a new one is made; the username survives, the password does not.
    const handleChangeType = () => {
        setChosenType(null);
        setMismatchMessage('');
        setPassword('');
    };

    const showError = (message: string) => {
        setErrorMessage(message);
        setErrorSnackBarOpen(true);
    };

    const handleLogin = async (e: React.FormEvent) => {
        setLoading(true);
        e.preventDefault();
        setErrorMessage('');
        setMismatchMessage('');

        try {
            const res = await initiateAuth({username: username, password: password});
            // The backend answers wrong credentials with an empty 401, which res.json() cannot parse.
            if (res.status === 401) {
                showError(isWorkstation ? "Wrong username or code" : "Wrong username or password");
                return;
            }
            const data = await res.json();
            if (!res.ok) {
                const errorMessage = "Failed to login";
                setErrorMessage(data.message ? data.message : errorMessage);
                setErrorSnackBarOpen(true);
                return;
            }

            // Decide before login()/localStorage so a mismatched account never becomes a session.
            let tokenRole: StaffRoles;
            try {
                tokenRole = jwtDecode<MyTokenPayload>(data.token).role;
            } catch {
                clearAuthToken();
                showError("Failed to login");
                return;
            }
            const actualType: AccountType = tokenRole === StaffRoles.WORKSTATION ? "WORKSTATION" : "PERSONAL";
            if (actualType !== accountType) {
                clearAuthToken();
                setMismatchMessage(mismatchText(actualType, fixedAccountType !== undefined));
                return;
            }

            if (typeof data.refreshToken === "string") {
                login(data.token, data.refreshToken);
            } else {
                login(data.token)
            }

            setAuthToken(data.token);

            navigate({ pathname: fromPathname, search: fromSearch }, {replace: true});
        } catch (e) {
            setErrorMessage(e.message ? e.message : errorMessage);
            setErrorSnackBarOpen(true);
        } finally {
            setLoading(false);
        }
    }

    return (
        <LtrBoundary>
            {/* Staff surface: browser auto-translate wraps text nodes in <font>, which makes React's
                removeChild of the swapped 'Login' text node throw NotFoundError. The button text is a
                <span> for the same reason, and the page opts out of translation. */}
            <Box translate="no" sx={{ display: 'flex', minHeight: '100vh', backgroundColor: brandWhite }}>

                <Box
                    sx={{
                        display: { xs: 'none', md: 'flex' },
                        flex: 1,
                        backgroundColor: brandGray,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRight: '1px solid #E0E0E0'
                    }}
                >
                    <Box
                        component="img"
                        src={logoImg}
                        alt="IC Pizza Logo"
                        sx={{
                            width: '50%',
                            maxWidth: '400px',
                            borderRadius: '50%',
                            boxShadow: '0 10px 30px rgba(0,0,0,0.1)'
                        }}
                    />
                </Box>


                <Box
                    sx={{
                        display: 'flex',
                        flex: 1,
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: { xs: 3, sm: 6, md: 8 },
                        backgroundColor: brandWhite
                    }}
                >
                    <Box sx={{ width: '100%', maxWidth: '400px' }}>

                        <Box
                            sx={{
                                display: { xs: 'flex', md: 'none' },
                                justifyContent: 'center',
                                mb: 4
                            }}
                        >
                            <Box
                                component="img"
                                src={logoImg}
                                alt="IC Pizza Logo"
                                sx={{ width: '170px', borderRadius: '50%' }}
                            />
                        </Box>

                        <Typography
                            variant="h4"
                            component="h1"
                            fontWeight="bold"
                            color="#1A1A24"
                            sx={{ mb: 1, fontSize: { xs: '2rem', md: '2.5rem' } }}
                        >
                            Blyat’, <br/>Zdarovo Nahui
                        </Typography>

                        <Typography variant="body1" color="textSecondary" sx={{ mb: 4 }}>
                            Login to your Account
                        </Typography>

                        {accountType === null ? (
                            <AccountTypeChooser onSelect={handleSelectType} disabled={loading} />
                        ) : (<>
                        {!fixedAccountType && (
                            <AccountTypeHeader
                                type={accountType}
                                onChange={handleChangeType}
                                disabled={loading}
                            />
                        )}

                        {mismatchMessage && (
                            <Alert severity="error" sx={{ mb: 2 }}>{mismatchMessage}</Alert>
                        )}

                        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

                            <TextField
                                label="Username"
                                variant="outlined"
                                fullWidth
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                disabled={loading}
                                // Usernames are case-sensitive, and phone keyboards capitalise the first letter.
                                inputProps={{autoCapitalize: "none", autoCorrect: "off", spellCheck: false}}
                                sx={{
                                    '& .MuiOutlinedInput-root': { borderRadius: '10px' }
                                }}
                            />

                            <TextField
                                label={isWorkstation ? "Code" : "Password"}
                                type={showPassword ? 'text' : 'password'}
                                variant="outlined"
                                fullWidth
                                required
                                value={password}
                                onChange={(e) => setPassword(isWorkstation ? sanitizeLoginCode(e.target.value) : e.target.value)}
                                disabled={loading}
                                inputProps={isWorkstation ? {
                                    inputMode: "numeric",
                                    pattern: "[0-9]*",
                                    maxLength: LOGIN_CODE_LENGTH,
                                    // Not "one-time-code": iOS would offer SMS codes, and this one never arrives by SMS.
                                    autoComplete: "off",
                                    "data-testid": "login-code-input",
                                } : undefined}
                                InputProps={{
                                    endAdornment: (
                                        <InputAdornment position="end">
                                            <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
                                                {showPassword ? <VisibilityOff /> : <Visibility />}
                                            </IconButton>
                                        </InputAdornment>
                                    )
                                }}
                                sx={{
                                    '& .MuiOutlinedInput-root': { borderRadius: '10px' }
                                }}
                            />

                            <Button
                                type="submit"
                                variant="contained"
                                size="large"
                                fullWidth
                                disabled={loading || username.length === 0 || !secretReady}
                                sx={{
                                    mt: 2,
                                    py: 1.8,
                                    borderRadius: '10px',
                                    backgroundColor: brandRed,
                                    textTransform: 'none',
                                    fontSize: '1.1rem',
                                    fontWeight: 'bold',
                                    boxShadow: '0 4px 14px 0 rgba(90, 81, 230, 0.39)',
                                    '&:hover': {
                                        backgroundColor: brandRedHover,
                                    }
                                }}
                            >
                                {loading ? <CircularProgress size={26} color="inherit" /> : <span>Login</span>}
                            </Button>
                        </form>
                        </>)}

                    </Box>
                </Box>

            </Box>

            <ErrorSnackbar
                open={errorSnackBarOpen}
                message={errorMessage}
                severity="error"
                handleClose={() => setErrorSnackBarOpen(false)}/>
        </LtrBoundary>
    );
}