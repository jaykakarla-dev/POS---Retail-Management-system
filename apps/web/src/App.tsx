import { ProfilePage } from './pages/ProfilePage';
import { watchScrollProgress } from './lib/scrollProgress';
import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider } from './context/StoreContext';
import { WorkspaceShell } from './components/WorkspaceShell';
import { SplashScreen } from './components/brand/AureliaBrand';
import { StorefrontPage } from './pages/StorefrontPage';
import { PosTerminalPage } from './pages/PosTerminalPage';
import { MobilePosAppPage } from './pages/MobilePosAppPage';
import { CustomerViewPage } from './pages/CustomerViewPage';
import { ErpAdminPage } from './pages/ErpAdminPage';
import { CustomerAppPage } from './pages/CustomerAppPage';
import { DeliveryAppPage } from './pages/DeliveryAppPage';
import { BuildsBrandPage } from './pages/BuildsBrandPage';

export const App: React.FC = () => {
  React.useEffect(watchScrollProgress, []);
  const [booting, setBooting] = useState(() => {
    const seen = sessionStorage.getItem('aurelia_boot_seen');
    return !seen;
  });

  function finishBoot() {
    sessionStorage.setItem('aurelia_boot_seen', '1');
    setBooting(false);
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <StoreProvider>
          {booting && <SplashScreen variant="pos" durationMs={1100} onFinish={finishBoot} />}
          <WorkspaceShell>
            <Routes>
              <Route path="/" element={<StorefrontPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/pos" element={<PosTerminalPage />} />
              <Route path="/mobile-pos" element={<MobilePosAppPage />} />
              <Route path="/customer-view" element={<CustomerViewPage />} />
              <Route path="/erp" element={<ErpAdminPage />} />
              <Route path="/customer-app" element={<CustomerAppPage />} />
              <Route path="/delivery-app" element={<DeliveryAppPage />} />
              <Route path="/builds" element={<BuildsBrandPage />} />
            </Routes>
          </WorkspaceShell>
        </StoreProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
