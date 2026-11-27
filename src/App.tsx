import { useEffect, useRef } from 'react';
import { bootSuperNova } from './platform/appEngine';

export default function App() {
  const booted = useRef(false);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    bootSuperNova();
  }, []);

  return (
    <>
      <div id="app" />
      <div id="modal-root" />
      <div id="toast-root" />
    </>
  );
}
