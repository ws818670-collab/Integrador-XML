import { Check, ToggleLeft, ToggleRight, Link as LinkIcon, ChevronUp, ChevronDown, Pencil, X } from "lucide-react";
import type { Sub } from "../utils/progresso";
import { useEffect, useState } from "react";

interface Props {
  sub: Sub;
  onUpdate: (updates: Partial<Sub>) => Promise<void>;
  // For select-type subtasks, pass the label to select
  onSelectOption?: (label: string) => Promise<void>;
  onMoveUp?: () => Promise<void> | void;
  onMoveDown?: () => Promise<void> | void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onEdit?: () => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
}

export default function SubtarefaItem({ sub, onUpdate, onSelectOption, onMoveUp, onMoveDown, canMoveUp = true, canMoveDown = true, onEdit, onDelete }: Props) {
  const [saving, setSaving] = useState(false);
  const [commentDraft, setCommentDraft] = useState<string>(sub.comentario || "");

  // Mantém o draft sincronizado quando o sub muda externamente
  useEffect(() => {
    setCommentDraft(sub.comentario || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub.id, sub.comentario]);

  // Toggle ativo state
  const handleToggleAtivo = async () => {
    setSaving(true);
    try {
      await onUpdate({ ativo: !sub.ativo });
    } finally {
      setSaving(false);
    }
  };

  // Toggle concluded state for check type
  const handleToggleCheck = async () => {
    if (sub.tipo !== "check") return;
    setSaving(true);
    try {
      await onUpdate({ concluida: !sub.concluida });
    } finally {
      setSaving(false);
    }
  };

  // Select option for select type (by label)
  const handleSelectOption = async (label: string) => {
    if (!onSelectOption || sub.tipo !== "select") return;
    setSaving(true);
    try {
      await onSelectOption(label);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`p-3 rounded-xl border transition-all duration-200 ${
      saving ? "opacity-50" : ""
    } ${
      sub.ativo === false ? "opacity-40 bg-gray-50 border-gray-200" : "bg-white border-gray-100 hover:border-gray-300 hover:shadow-sm"
    }`}>
      <div className="flex items-start gap-3">
        {/* Toggle ativo */}
        <button
          onClick={handleToggleAtivo}
          disabled={saving}
          className={`p-1.5 rounded-lg transition-all ${
            sub.ativo === false
              ? "text-gray-400 hover:text-blue-500 hover:bg-blue-50"
              : "text-blue-500 hover:text-blue-600 hover:bg-blue-50"
          }`}
          title={sub.ativo ? "Desativar item" : "Ativar item"}
        >
          {sub.ativo === false ? (
            <ToggleLeft className="w-5 h-5" />
          ) : (
            <ToggleRight className="w-5 h-5" />
          )}
        </button>

        {/* Coluna principal: header (horizontal) + campos abaixo */}
        <div className="flex-1">
          {/* Header horizontal */}
          <div className="flex items-center gap-2">
            {sub.tipo === "grupo" ? (
              // Renderiza como separador visual (título de seção)
              <div className="w-full">
                <div className="flex items-center gap-3 py-3">
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-gray-300 to-transparent" />
                  <span className="text-xs font-bold text-gray-600 uppercase tracking-wider px-3 py-1.5 bg-gradient-to-r from-gray-100 to-gray-50 rounded-full border border-gray-200">{sub.titulo}</span>
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-gray-300 to-transparent" />
                </div>
              </div>
            ) : sub.tipo === "check" ? (
              // Se peso === 0, renderiza apenas como informação (sem botão de check)
              sub.peso === 0 ? (
                <div className="flex items-center gap-3 text-gray-600">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-200 flex items-center justify-center shrink-0 shadow-sm">
                    <span className="text-xs text-blue-600 font-bold">i</span>
                  </div>
                  <span className="text-sm font-medium">{sub.titulo}</span>
                </div>
              ) : (
                <button
                  onClick={handleToggleCheck}
                  disabled={saving || sub.ativo === false}
                  className={`flex items-center gap-3 transition-all group ${
                    sub.concluida ? "text-emerald-600" : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                    sub.concluida
                      ? "bg-gradient-to-br from-emerald-500 to-emerald-600 border-emerald-600 shadow-lg shadow-emerald-500/30"
                      : "border-gray-300 group-hover:border-blue-400 group-hover:bg-blue-50"
                  }`}>
                    {sub.concluida && <Check className="w-4 h-4 text-white" />}
                  </div>
                  <span className={`font-medium ${sub.concluida ? "line-through opacity-60" : ""}`}>{sub.titulo}</span>
                </button>
              )
            ) : (
              <div className="flex-1">
                <p className="font-semibold text-gray-900 mb-3">{sub.titulo}</p>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const anyOps = sub.opcoes || [];
                    const labels: string[] = Array.isArray(anyOps)
                      ? (typeof anyOps[0] === "string"
                          ? (anyOps as string[])
                          : (anyOps as any[]).map(o => (o?.label ?? "")).filter(Boolean))
                      : [];
                    const selected = (sub.valor || "").toString();
                    return labels.map((label, idx) => {
                      const isSel = selected && selected.toLowerCase() === label.toLowerCase();
                      return (
                        <button
                          key={`${label}-${idx}`}
                          onClick={() => handleSelectOption(label)}
                          disabled={saving || sub.ativo === false}
                          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                            isSel
                              ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-300"
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200 hover:shadow-md hover:ring-2 hover:ring-gray-300"
                          }`}
                        >
                          {isSel && <Check className="w-4 h-4 inline mr-1" />}
                          {label}
                        </button>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* Botões de ação modernizados */}
            <div className="ml-auto flex items-center gap-1.5 shrink-0">
              {onEdit && (
                <button
                  type="button"
                  title="Editar subtarefa"
                  className="p-2 rounded-lg hover:bg-blue-50 hover:text-blue-600 text-gray-500 transition-all"
                  onClick={() => onEdit()}
                  disabled={saving}
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  title="Excluir subtarefa"
                  className="p-2 rounded-lg hover:bg-red-50 hover:text-red-600 text-gray-500 transition-all"
                  onClick={() => onDelete()}
                  disabled={saving}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <div className="w-px h-6 bg-gray-200 mx-1" />
              <button
                type="button"
                title="Mover para cima"
                className={`p-2 rounded-lg transition-all ${
                  !canMoveUp
                    ? "opacity-30 cursor-not-allowed"
                    : "hover:bg-gray-100 hover:text-gray-900 text-gray-500"
                }`}
                onClick={() => canMoveUp && onMoveUp && onMoveUp()}
                disabled={!canMoveUp || saving || sub.ativo === false}
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Mover para baixo"
                className={`p-2 rounded-lg transition-all ${
                  !canMoveDown
                    ? "opacity-30 cursor-not-allowed"
                    : "hover:bg-gray-100 hover:text-gray-900 text-gray-500"
                }`}
                onClick={() => canMoveDown && onMoveDown && onMoveDown()}
                disabled={!canMoveDown || saving || sub.ativo === false}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Campos abaixo - não mostrar para tipo "grupo" ou peso === 0 */}
          {sub.tipo !== "grupo" && sub.peso !== 0 && (
            <div className="flex flex-col mt-4 space-y-4">
              {/* Campo de comentários (edição com confirmação) */}
              <div className="flex flex-col w-full">
                <label className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">Comentário</label>
                <textarea
                  className="input-modern resize-none"
                  rows={3}
                  value={commentDraft}
                  disabled={saving || sub.ativo === false}
                  placeholder="Adicione observações ou notas relevantes..."
                  onChange={(e) => setCommentDraft(e.target.value)}
                />
              {/* Ações de confirmar/cancelar aparecem quando há alterações não salvas */}
              {sub.ativo !== false && (commentDraft ?? "") !== (sub.comentario ?? "") && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onUpdate({ comentario: commentDraft });
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {saving ? "Salvando..." : "Salvar"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={saving}
                    onClick={() => setCommentDraft(sub.comentario || "")}
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>

            {/* Campo de URL */}
            <div className="flex flex-col w-full">
              <label className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">URL relacionada</label>
              <div className="flex items-center gap-3">
                <input
                  type="url"
                  className="input-modern flex-1"
                  value={sub.url || ""}
                  disabled={saving || sub.ativo === false}
                  placeholder="https://exemplo.com"
                  onChange={async (e) => {
                    setSaving(true);
                    await onUpdate({ url: e.target.value });
                    setSaving(false);
                  }}
                />
                {sub.url && (
                  <a
                    href={sub.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl bg-blue-500 hover:bg-blue-600 text-white shadow-lg shadow-blue-500/30 transition-all hover:scale-105"
                    title="Abrir link em nova aba"
                  >
                    <LinkIcon className="w-5 h-5" />
                  </a>
                )}
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
