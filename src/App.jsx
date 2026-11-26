import React, { useEffect, useState } from 'react';
import StudentExam from './components/StudentExam.jsx';
import AdminPanel from './components/AdminPanel.jsx';

export default function App() {
  const [route, setRoute] = useState(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'student'
  );

  useEffect(() => {
    const onPop = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'student');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(next) {
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(next);
  }

  if (route === 'admin') {
    return <AdminPanel onGoStudent={() => navigate('student')} />;
  }

  return <StudentExam onGoAdmin={() => navigate('admin')} />;
}

