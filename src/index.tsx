import React from 'react';
import ReactDOM from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {AppProviders} from './app/providers';
import {AppRouter} from './app/router';
import {installGlobalErrorHandlers} from './shared/utils/globalErrorHandlers';
import {initAuthTokenStorage} from './shared/auth/authToken';
import {installCrewBackButton} from './shared/platform/crewBackButton';
import {installCrewPushListeners} from './shared/platform/crewPush';

installGlobalErrorHandlers();
installCrewBackButton();
// Before the first render: a notification tap that launched the app must find a listener.
void installCrewPushListeners();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element not found');
const root = ReactDOM.createRoot(rootElement);

// The staff token cache must be loaded before anything can call authFetch; outside the Kitchen
// shell this resolves immediately.
initAuthTokenStorage().then(() => {
    root.render(
        <React.StrictMode>
            <BrowserRouter>
                <AppProviders>
                    <AppRouter/>
                </AppProviders>
            </BrowserRouter>
        </React.StrictMode>
    );
});
