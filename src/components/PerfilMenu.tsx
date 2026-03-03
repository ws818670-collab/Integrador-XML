import React, { useState, useEffect } from "react";
import { useTheme } from "../contexts/ThemeContext";

export default function PerfilMenu({ onClose }: { onClose?: () => void }) {
  const { userName, setTheme, bgColor, sidebarColor, resetTheme } = useTheme();
  const [local, setLocal] = useState({ bgColor, sidebarColor });

  useEffect(() => {
    setLocal({ bgColor, sidebarColor });
  }, [bgColor, sidebarColor]);

  function apply() {
    setTheme(local);
    onClose?.();
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Perfil</h2>
          <button className="btn-ghost" onClick={onClose}>Fechar</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Usuário</h3>
            <div className="card p-4">
              <p className="text-sm text-gray-600">Nome:</p>
              <p className="text-base font-medium">{userName || "(não definido)"}</p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Tema</h3>
            <div className="card p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Cor do plano de fundo</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={local.bgColor}
                    onChange={e => setLocal(p => ({ ...p, bgColor: e.target.value }))}
                    className="w-16 h-12 rounded cursor-pointer"
                  />
                  <span className="text-sm text-gray-500">{local.bgColor}</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Cor da barra lateral</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={local.sidebarColor}
                    onChange={e => setLocal(p => ({ ...p, sidebarColor: e.target.value }))}
                    className="w-16 h-12 rounded cursor-pointer"
                  />
                  <span className="text-sm text-gray-500">{local.sidebarColor}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3 justify-end">
          <button className="btn-secondary" onClick={resetTheme}>Restaurar padrão</button>
          <button className="btn btn-primary" onClick={apply}>Aplicar</button>
        </div>
      </div>
    </div>
  );
}
