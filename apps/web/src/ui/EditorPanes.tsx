import { useState, type ReactNode } from 'react';
import { useCatalogContext } from '../catalog/CatalogContext';
import { useI18n } from '../i18n/store';
import { CatalogPane } from './CatalogPane';
import { useCatalogCollapsed } from './catalog-pane';
import { initialEditMode, saveEditMode, type EditMode } from './edit-mode';

type Pane = 'search' | 'deck';

/** Modo (Editar/Visualizar) e aba do celular de um editor; Visualizar mostra sempre a lista. */
export function useEditorPanes(isEmpty: boolean, firstPane: Pane = 'search') {
  const [pane, setPane] = useState<Pane>(firstPane);
  const [editMode, setEditMode] = useState<EditMode>(() => initialEditMode(isEmpty));
  const changeEditMode = (next: EditMode) => {
    setEditMode(next);
    saveEditMode(next);
    if (next === 'view') setPane('deck');
  };
  return { pane, setPane, editMode, changeEditMode, viewing: editMode === 'view' };
}

/** Catálogo e lista lado a lado; no celular, em abas. */
export function EditorPanes(props: {
  readonly panes: ReturnType<typeof useEditorPanes>;
  readonly searchTab: string;
  readonly listTab: ReactNode;
  readonly noCatalog: string;
  readonly catalog: ReactNode;
  /** A lista (`section.editor-deck`). */
  readonly children: ReactNode;
}) {
  const { pane, setPane, editMode, viewing } = props.panes;
  const { data } = useCatalogContext();
  const { m } = useI18n();
  const [collapsed, setCollapsed] = useCatalogCollapsed();
  const tab = (value: Pane, label: ReactNode) => (
    <button
      type="button"
      role="tab"
      aria-selected={pane === value}
      className="editor-tab"
      onClick={() => setPane(value)}
    >
      {label}
    </button>
  );
  return (
    <>
      <div className="editor-tabs" role="tablist" aria-label={m.editor.sections} hidden={viewing}>
        {tab('search', props.searchTab)}
        {tab('deck', props.listTab)}
      </div>

      <div
        className="editor-layout"
        data-pane={viewing ? 'deck' : pane}
        data-mode={editMode}
        data-catalog={collapsed ? 'collapsed' : 'open'}
      >
        <CatalogPane
          label={props.searchTab}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          hidden={viewing}
        >
          {!data && <p className="muted small">{props.noCatalog}</p>}
          {props.catalog}
        </CatalogPane>
        {props.children}
      </div>
    </>
  );
}
