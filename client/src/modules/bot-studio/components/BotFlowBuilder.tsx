import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Save,
  FileCode2,
  Plus,
  Trash2,
  Pencil,
  X,
  Check,
  MessageSquareCode,
  GitFork,
  Phone,
  Globe,
  Link2,
  Sparkles,
  Smartphone,
  Send,
  RotateCcw,
  Code2
} from 'lucide-react';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

import { botFlowService } from '../../../services/bot-flow.service';
import { templateService } from '../../../services/template.service';
import { getErrorMessage } from '../../../services/api';
import { ApiIntegrationModal } from '../../../components/common';
import type {
  BotFlow,
  BotFlowButton,
  SubTemplate,
  SubTemplateButton,
  SubTemplateHeaderType,
  CreateBotFlowPayload,
  UpdateBotFlowPayload
} from '../../../types/bot-flow.types';
import type { Application } from '../../../types/application.types';
import type { Template } from '../../../types/template.types';
import { Button, Input, Dropdown, Badge } from '../../../components/ui';
import type { DropdownOption } from '../../../components/ui/Dropdown/Dropdown.types';

interface BotFlowBuilderProps {
  initialFlow?: BotFlow | null;
  applications: Application[];
  autoOpenSimulator?: boolean;
  onBack: () => void;
  onSaved: () => void;
  onOpenLinkedFlow?: (flow: BotFlow) => void;
}

// ---------------------------------------------------------------------------
// Helper: Extract unique variables from text (e.g. {{1}}, {{name}})
// ---------------------------------------------------------------------------
const extractVariables = (text: string): string[] => {
  if (!text) return [];
  const matches = text.match(/\{\{([a-zA-Z0-9_-]+)\}\}/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(2, -2).trim())));
};

const extractTemplateButtons = (tpl?: Template | null) => {
  if (!tpl?.components) return [];
  const topButtons = tpl.components.find((c) => c.type === 'BUTTONS')?.buttons || [];
  if (topButtons.length > 0) return topButtons;

  const carouselComp = tpl.components.find((c) => (c.type as string) === 'CAROUSEL') as any;
  if (!carouselComp?.cards?.length) return [];

  const seen = new Set<string>();
  const collected: any[] = [];
  for (const card of carouselComp.cards) {
    const cardBtns = card.components?.find((cc: any) => cc.type === 'BUTTONS')?.buttons || [];
    for (const btn of cardBtns) {
      const key = `${btn.type || 'QUICK_REPLY'}::${btn.text}`;
      if (!seen.has(key)) {
        seen.add(key);
        collected.push(btn);
      }
    }
  }
  return collected;
};

// ---------------------------------------------------------------------------
// Helper: Replace variables with sample values for live preview
// ---------------------------------------------------------------------------
const renderWithSampleValues = (text: string, samples: Record<string, string>): string => {
  if (!text) return '';
  return text.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, (match, key) => {
    return samples[key] !== undefined && samples[key].trim() !== '' ? samples[key].trim() : match;
  });
};

// ---------------------------------------------------------------------------
// Helper: Render body text with highlighted variable tags
// ---------------------------------------------------------------------------
const renderFormattedBodyText = (text: string, samples?: Record<string, string>) => {
  if (!text) return null;
  const parts = text.split(/(\{\{[a-zA-Z0-9_-]+\}\})/g);
  return parts.map((part, i) => {
    if (part.startsWith('{{') && part.endsWith('}}')) {
      const key = part.slice(2, -2).trim();
      const sampleVal = samples?.[key];
      return (
        <span
          key={i}
          className="flow-variable-highlight"
          title={sampleVal ? `Sample: "${sampleVal}"` : `Variable: {{${key}}}`}
        >
          {sampleVal ? `${sampleVal} ({{${key}}})` : part}
        </span>
      );
    }
    return part;
  });
};

// ---------------------------------------------------------------------------
// Tree Helpers: Locate and update nodes at arbitrary path depth
// ---------------------------------------------------------------------------
interface NodeLookupResult {
  buttonText: string;
  buttonType?: string;
  subTemplate?: SubTemplate;
}

const getNodeAtPath = (buttons: BotFlowButton[], path: number[]): NodeLookupResult | null => {
  if (path.length === 0) return null;
  const rootIndex = path[0];
  const rootBtn = buttons[rootIndex];
  if (!rootBtn) return null;

  if (path.length === 1) {
    return {
      buttonText: rootBtn.buttonText,
      buttonType: rootBtn.buttonType || 'QUICK_REPLY',
      subTemplate: rootBtn.subTemplate
    };
  }

  let currentSubTemplate: SubTemplate | undefined = rootBtn.subTemplate;
  let currentBtnText: string = rootBtn.buttonText;
  let currentBtnType: string = rootBtn.buttonType || 'QUICK_REPLY';

  for (let i = 1; i < path.length; i++) {
    if (!currentSubTemplate || !currentSubTemplate.childButtons) return null;
    const childIdx = path[i];
    const childBtn = currentSubTemplate.childButtons[childIdx];
    if (!childBtn) return null;

    currentBtnText = childBtn.buttonText;
    currentBtnType = childBtn.actionType;
    if (i === path.length - 1) {
      return {
        buttonText: currentBtnText,
        buttonType: currentBtnType,
        subTemplate: childBtn.subTemplate
      };
    }
    currentSubTemplate = childBtn.subTemplate;
  }

  return null;
};

const updateSubTemplateAtPath = (
  buttons: BotFlowButton[],
  path: number[],
  newSubTemplate: SubTemplate | undefined
): BotFlowButton[] => {
  if (path.length === 0) return buttons;

  const updateChild = (childButtons: SubTemplateButton[], remainingPath: number[]): SubTemplateButton[] => {
    const [idx, ...rest] = remainingPath;
    return childButtons.map((cb, i) => {
      if (i !== idx) return cb;
      if (rest.length === 0) {
        return {
          ...cb,
          subTemplate: newSubTemplate
        };
      }
      if (!cb.subTemplate) return cb;
      return {
        ...cb,
        subTemplate: {
          ...cb.subTemplate,
          childButtons: updateChild(cb.subTemplate.childButtons || [], rest)
        }
      };
    });
  };

  const rootIndex = path[0];
  return buttons.map((rootBtn, i) => {
    if (i !== rootIndex) return rootBtn;
    if (path.length === 1) {
      return {
        ...rootBtn,
        subTemplate: newSubTemplate
      };
    }
    if (!rootBtn.subTemplate) return rootBtn;
    return {
      ...rootBtn,
      subTemplate: {
        ...rootBtn.subTemplate,
        childButtons: updateChild(rootBtn.subTemplate.childButtons || [], path.slice(1))
      }
    };
  });
};

// ---------------------------------------------------------------------------
// Recursive Canvas Node Component: Renders response card and downstream replies
// ---------------------------------------------------------------------------
interface CanvasResponseNodeProps {
  subTemplate: SubTemplate;
  parentButtonText: string;
  path: number[];
  level: number;
  allFlows: BotFlow[];
  approvedTemplates: Template[];
  isMirroredFromLinkedFlow?: boolean;
  onEdit: (path: number[]) => void;
  onDetach: (path: number[], label: string) => void;
  onAddReply: (path: number[]) => void;
  onOpenLinkedFlow?: (flow: BotFlow) => void;
}

const CanvasResponseNode: React.FC<CanvasResponseNodeProps> = ({
  subTemplate,
  parentButtonText,
  path,
  level,
  allFlows,
  approvedTemplates,
  isMirroredFromLinkedFlow = false,
  onEdit,
  onDetach,
  onAddReply,
  onOpenLinkedFlow
}) => {
  const cardClassName = level === 1 ? 'flow-subtemplate-card' : 'flow-nested-subtemplate-card';
  const headerClassName = level === 1 ? 'flow-subtemplate-card-header' : 'flow-nested-subtemplate-header';
  const titleClassName = level === 1 ? 'flow-subtemplate-card-title' : 'flow-nested-subtemplate-title';

  const liveLinkedTemplate = subTemplate.linkedTemplateName
    ? approvedTemplates.find((t) => t.name === subTemplate.linkedTemplateName) || null
    : null;
  const displayHeaderType: SubTemplateHeaderType = liveLinkedTemplate
    ? ((liveLinkedTemplate.components?.find((c) => c.type === 'HEADER')?.format as SubTemplateHeaderType) || 'NONE')
    : subTemplate.headerType;
  const displayHeaderText = liveLinkedTemplate
    ? liveLinkedTemplate.components?.find((c) => c.type === 'HEADER')?.text
    : subTemplate.headerText;
  const displayBodyText = liveLinkedTemplate
    ? liveLinkedTemplate.components?.find((c) => c.type === 'BODY')?.text || subTemplate.bodyText || ''
    : subTemplate.bodyText || '';
  const displayFooterText = liveLinkedTemplate
    ? liveLinkedTemplate.components?.find((c) => c.type === 'FOOTER')?.text
    : subTemplate.footerText;
  const displayChildButtons: SubTemplateButton[] = liveLinkedTemplate
    ? (liveLinkedTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons || [])
        .filter((b) => b.type === 'QUICK_REPLY')
        .slice(0, 3)
        .map((b, idx) => ({
          buttonId: `live_qr_${idx}`,
          buttonText: b.text.slice(0, 20),
          actionType: 'QUICK_REPLY'
        }))
    : subTemplate.childButtons || [];

  const hasVariables = subTemplate.variables && subTemplate.variables.length > 0;
  const linkedFlow = subTemplate.linkedTemplateName
    ? allFlows.find((f) => f.metaTemplateName === subTemplate.linkedTemplateName) || null
    : null;
  const linkedChildren = (subTemplate.childButtons || [])
    .map((cb, cIdx) => ({ cb, cIdx }))
    .filter(({ cb }) => cb.actionType === 'QUICK_REPLY' && Boolean(cb.subTemplate));
  const mirroredFlowChildren = linkedFlow
    ? (linkedFlow.buttons || [])
        .map((b, bIdx) => ({ b, bIdx }))
        .filter(({ b }) => Boolean(b.subTemplate))
    : [];

  return (
    <div className="flow-h-node-row">
      <div className="flow-h-card-slot">
        <div className={cardClassName}>
        {/* Node Header */}
        <div className={headerClassName}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: '1 1 180px' }}>
            <div className={titleClassName} style={{ flexWrap: 'wrap' }}>
              {level === 1 ? <Link2 size={15} /> : <GitFork size={13} />}
              <span style={{ wordBreak: 'break-word' }}>
                {level === 1 ? `Response to: "${parentButtonText}"` : `↳ Level ${level} Response to: "${parentButtonText}"`}
              </span>
            </div>
            {(subTemplate.linkedTemplateName || hasVariables) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {subTemplate.linkedTemplateName && (
                  <Badge variant="primary" size="sm">
                    Template: {subTemplate.linkedTemplateName}
                  </Badge>
                )}
                {hasVariables && (
                  <Badge variant="info" size="sm">
                    {subTemplate.variables?.length} Variables
                  </Badge>
                )}
              </div>
            )}
          </div>

          {!isMirroredFromLinkedFlow && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', flexShrink: 0 }}>
              {linkedFlow && onOpenLinkedFlow && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Pencil size={11} />}
                  onClick={() => onOpenLinkedFlow(linkedFlow)}
                  title="Edit original Bot Flow (changes sync everywhere)"
                  style={{ height: '26px', fontSize: '11px', padding: '0 8px' }}
                >
                  Edit Original
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                icon={<Pencil size={11} />}
                onClick={() => onEdit(path)}
                title="Edit this Response"
                style={{ height: '26px', fontSize: '11.5px', padding: '0 8px' }}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 size={12} />}
                style={{ color: 'var(--danger)', height: '26px', padding: '0 6px' }}
                onClick={() => onDetach(path, parentButtonText)}
                title="Detach this Response"
              >
                Detach
              </Button>
            </div>
          )}
        </div>

        {/* Header Preview */}
        {displayHeaderType !== 'NONE' && (
          <div
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: level === 1 ? 'var(--primary)' : 'var(--accent)',
              padding: '4px 8px',
              background: level === 1 ? 'var(--primary-light)' : 'var(--accent-light)',
              borderRadius: '4px',
              display: 'inline-block'
            }}
          >
            Header ({displayHeaderType}):{' '}
            {displayHeaderText || subTemplate.headerMediaUrl || ''}
          </div>
        )}

        {/* Message Body with Highlighted Variables */}
        <div
          style={{
            fontSize: '13px',
            color: 'var(--text-primary)',
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            background: 'var(--bg-page)',
            padding: '12px',
            borderRadius: '8px',
            border: '1px solid var(--border)'
          }}
        >
          {renderFormattedBodyText(displayBodyText, subTemplate.sampleVariables)}
        </div>

        {/* Footer text */}
        {displayFooterText && (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {displayFooterText}
          </div>
        )}

        {/* Action Buttons */}
        {displayChildButtons.length > 0 && (
          <div style={{ marginTop: '4px' }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
              Action Buttons ({displayChildButtons.length}/3):
            </div>

            <div className="flow-child-buttons-grid">
              {displayChildButtons.map((cb, cIdx) => {
                const isQuickReply = cb.actionType === 'QUICK_REPLY';
                const linkedFlowBtn = linkedFlow?.buttons?.find((b) => b.buttonText === cb.buttonText);
                const isLinked = Boolean(cb.subTemplate || linkedFlowBtn?.subTemplate);
                const childPath = [...path, cIdx];

                return (
                  <div key={cIdx} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="flow-child-button-pill">
                      {isQuickReply && <span style={{ color: 'var(--accent)' }}>🔘</span>}
                      {cb.actionType === 'URL' && <Globe size={12} style={{ color: 'var(--info)' }} />}
                      {cb.actionType === 'CALL' && <Phone size={12} style={{ color: 'var(--success)' }} />}
                      <span>{cb.buttonText}</span>
                    </span>

                    {isLinked && (
                      <Badge variant="success" size="sm" dot>
                        Linked
                      </Badge>
                    )}

                    {/* Quick Reply: show [Add Reply] only if unlinked and not governed by a linked flow */}
                    {!isMirroredFromLinkedFlow && !linkedFlow && isQuickReply && !isLinked && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Plus size={11} />}
                        onClick={() => onAddReply(childPath)}
                        title="Add automated response for this button"
                        style={{ height: '24px', fontSize: '11px', padding: '0 8px' }}
                      >
                        Add Reply
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Downstream Child Quick Reply Responses branching horizontally to the right */}
      {(linkedChildren.length > 0 || mirroredFlowChildren.length > 0) && (
        <>
          <div className="flow-h-connector">
            <div className="flow-h-connector-line" />
          </div>
          <div className="flow-h-children-col">
            {linkedChildren.map(({ cb, cIdx }) => {
              const childPath = [...path, cIdx];
              return (
                <CanvasResponseNode
                  key={`child-${cIdx}`}
                  subTemplate={cb.subTemplate!}
                  parentButtonText={cb.buttonText}
                  path={childPath}
                  level={level + 1}
                  allFlows={allFlows}
                  approvedTemplates={approvedTemplates}
                  isMirroredFromLinkedFlow={isMirroredFromLinkedFlow}
                  onEdit={onEdit}
                  onDetach={onDetach}
                  onAddReply={onAddReply}
                  onOpenLinkedFlow={onOpenLinkedFlow}
                />
              );
            })}
            {mirroredFlowChildren.map(({ b, bIdx }) => (
              <CanvasResponseNode
                key={`linked-${bIdx}`}
                subTemplate={b.subTemplate!}
                parentButtonText={b.buttonText}
                path={[...path, bIdx]}
                level={level + 1}
                allFlows={allFlows}
                approvedTemplates={approvedTemplates}
                isMirroredFromLinkedFlow
                onEdit={onEdit}
                onDetach={onDetach}
                onAddReply={onAddReply}
                onOpenLinkedFlow={onOpenLinkedFlow}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Simulator Chat Message Type
// ---------------------------------------------------------------------------
interface SimMessage {
  id: string;
  sender: 'bot' | 'user';
  headerType?: SubTemplateHeaderType;
  headerText?: string;
  headerMediaUrl?: string;
  bodyText: string;
  footerText?: string;
  buttons?: Array<{
    text: string;
    buttonType?: string;
    actionType?: string;
    subTemplate?: SubTemplate;
    url?: string;
    phone?: string;
  }>;
  time: string;
}

// ===========================================================================
// Main Component: BotFlowBuilder
// ===========================================================================
export const BotFlowBuilder: React.FC<BotFlowBuilderProps> = ({
  initialFlow,
  applications,
  autoOpenSimulator = false,
  onBack,
  onSaved,
  onOpenLinkedFlow
}) => {
  const isEditing = Boolean(initialFlow?._id);

  // Flow Details State
  const [flowName, setFlowName] = useState(initialFlow?.name || '');
  const [description, setDescription] = useState(initialFlow?.description || '');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    initialFlow?.applicationId || null
  );
  const [selectedTemplateName, setSelectedTemplateName] = useState<string | null>(
    initialFlow?.metaTemplateName || null
  );

  // Standalone Fallback Response Template State
  const [fallbackTemplate, setFallbackTemplate] = useState<SubTemplate | undefined>(
    initialFlow?.fallbackTemplate
  );
  const [fallbackMessage, setFallbackMessage] = useState<string>(
    initialFlow?.fallbackMessage || initialFlow?.fallbackTemplate?.bodyText || ''
  );

  // Meta Templates Lookup
  const [approvedTemplates, setApprovedTemplates] = useState<Template[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Current Selected Meta Template Data
  const [currentTemplate, setCurrentTemplate] = useState<Template | null>(null);

  // Interactive Buttons State (Tree root buttons)
  const [buttonsState, setButtonsState] = useState<BotFlowButton[]>(initialFlow?.buttons || []);

  // Saving states
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [apiCodeOpen, setApiCodeOpen] = useState(false);
  const [didAutoOpenSim, setDidAutoOpenSim] = useState(false);

  // Sync state if initialFlow changes or loads
  useEffect(() => {
    if (initialFlow) {
      if (initialFlow.applicationId) {
        setSelectedAppId(initialFlow.applicationId);
      }
      if (initialFlow.metaTemplateName) {
        setSelectedTemplateName(initialFlow.metaTemplateName);
      }
      if (initialFlow.name) {
        setFlowName(initialFlow.name);
      }
      if (initialFlow.description !== undefined) {
        setDescription(initialFlow.description);
      }
      if (initialFlow.fallbackTemplate) {
        setFallbackTemplate(initialFlow.fallbackTemplate);
      }
      if (initialFlow.fallbackMessage) {
        setFallbackMessage(initialFlow.fallbackMessage);
      }
      if (initialFlow.buttons && initialFlow.buttons.length > 0) {
        setButtonsState(initialFlow.buttons);
      }
    }
  }, [initialFlow]);

  // ---------------------------------------------------------------------------
  // Single Slide-Over Drawer State for ANY node or Fallback
  // ---------------------------------------------------------------------------
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isEditingFallback, setIsEditingFallback] = useState(false);
  const [activeButtonPath, setActiveButtonPath] = useState<number[] | null>(null);
  const [activeButtonLabel, setActiveButtonLabel] = useState<string>('');

  // Drawer Form State
  const [drawerResponseMode, setDrawerResponseMode] = useState<'CUSTOM' | 'LINKED_TEMPLATE'>('CUSTOM');
  const [drawerLinkedTemplateName, setDrawerLinkedTemplateName] = useState<string | null>(null);
  const [allFlows, setAllFlows] = useState<BotFlow[]>([]);
  const [drawerHeaderType, setDrawerHeaderType] = useState<SubTemplateHeaderType>('NONE');
  const [drawerHeaderText, setDrawerHeaderText] = useState('');
  const [drawerHeaderMediaUrl, setDrawerHeaderMediaUrl] = useState('');
  const [drawerBodyText, setDrawerBodyText] = useState('');
  const [drawerFooterText, setDrawerFooterText] = useState('');
  const [drawerChildButtons, setDrawerChildButtons] = useState<SubTemplateButton[]>([]);
  const [drawerSampleVariables, setDrawerSampleVariables] = useState<Record<string, string>>({});

  // ---------------------------------------------------------------------------
  // Realtime Variable Detection in Drawer (Header Text, Media URL & Body)
  // ---------------------------------------------------------------------------
  const detectedVariables = useMemo(() => {
    const headerTextVars = drawerHeaderType === 'TEXT' ? extractVariables(drawerHeaderText) : [];
    const mediaVars =
      ['IMAGE', 'DOCUMENT', 'VIDEO'].includes(drawerHeaderType) ? extractVariables(drawerHeaderMediaUrl) : [];
    const bodyVars = extractVariables(drawerBodyText);
    return Array.from(new Set([...headerTextVars, ...mediaVars, ...bodyVars]));
  }, [drawerHeaderType, drawerHeaderText, drawerHeaderMediaUrl, drawerBodyText]);

  // ---------------------------------------------------------------------------
  // Interactive Simulator Modal State
  // ---------------------------------------------------------------------------
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simMessages, setSimMessages] = useState<SimMessage[]>([]);
  const [simInputText, setSimInputText] = useState('');

  // Fetch approved templates & existing bot flows (for linked-template detection)
  const fetchApprovedTemplates = useCallback(async () => {
    try {
      setLoadingTemplates(true);
      const [res, flowsRes] = await Promise.all([
        templateService.getTemplates({ limit: 100 }),
        botFlowService.getBotFlows({ limit: 100 }).catch(() => ({ items: [] as BotFlow[] }))
      ]);
      const usableTemplates = (res.items || []).filter(
        (t) => t.status === 'APPROVED' || t.status === 'PENDING'
      );
      setApprovedTemplates(usableTemplates);
      setAllFlows(flowsRes.items);

      if (initialFlow?.metaTemplateName) {
        const found = usableTemplates.find((t) => t.name === initialFlow.metaTemplateName);
        if (found) {
          setCurrentTemplate(found);
          const metaButtons = extractTemplateButtons(found);
          setButtonsState((prev) =>
            prev.map((b, idx) => {
              const matchedMb = metaButtons[idx] || metaButtons.find((mb) => mb.text === b.buttonText);
              return {
                ...b,
                buttonType: b.buttonType || matchedMb?.type || 'QUICK_REPLY'
              };
            })
          );
        }
      }
    } catch (err: unknown) {
      console.warn('Could not load approved templates:', err);
    } finally {
      setLoadingTemplates(false);
    }
  }, [initialFlow]);

  useEffect(() => {
    fetchApprovedTemplates();
  }, [fetchApprovedTemplates]);

  // Handle Application Selection in Add Mode
  const handleSelectApplication = (appId: string | null) => {
    setSelectedAppId(appId);
    // If not editing, clear selected template when application changes
    if (!isEditing) {
      setSelectedTemplateName(null);
      setCurrentTemplate(null);
      setButtonsState([]);
    }
  };

  // Filter templates: show all approved templates for the selected application OR common templates
  const filteredTemplates = useMemo(() => {
    if (!selectedAppId) return [];

    return approvedTemplates.filter((t) => {
      const isCommon =
        t.applicationId === 'COMMON' ||
        t.applicationId === 'ALL' ||
        t.applicationIds?.includes('COMMON') ||
        t.applicationIds?.includes('ALL') ||
        t.name.startsWith('common') ||
        t.name === 'hello_world';
      const isAssigned =
        t.applicationId === selectedAppId ||
        t.applicationIds?.includes(selectedAppId);
      return isCommon || isAssigned;
    });
  }, [approvedTemplates, selectedAppId]);

  // Handle template selection change
  const handleSelectTemplate = (templateName: string | null) => {
    if (!templateName) {
      setSelectedTemplateName(null);
      setCurrentTemplate(null);
      setButtonsState([]);
      return;
    }

    if (!isEditing) {
      const existingFlow = allFlows.find((f) => f.metaTemplateName === templateName);
      if (existingFlow && onOpenLinkedFlow) {
        toast.info(`Loaded existing ${existingFlow.isDraft ? 'draft' : 'active'} flow for "${templateName}".`);
        onOpenLinkedFlow(existingFlow);
        return;
      }
    }

    setSelectedTemplateName(templateName);

    const template = filteredTemplates.find((t) => t.name === templateName);
    if (!template) return;

    setCurrentTemplate(template);

    if (!flowName.trim()) {
      setFlowName(`${template.name.replace(/_/g, ' ')} Flow`);
    }

    const metaButtons = extractTemplateButtons(template);

    const newButtonsState: BotFlowButton[] = metaButtons.map((mb, idx) => {
      const existing = initialFlow?.buttons?.find((b) => b.buttonText === mb.text || b.buttonIndex === idx);
      return {
        buttonId: `btn_${idx}_${Date.now()}`,
        buttonIndex: idx,
        buttonText: mb.text,
        buttonType: mb.type || 'QUICK_REPLY',
        actionType: 'SUB_TEMPLATE',
        subTemplate: existing?.subTemplate
      };
    });

    setButtonsState(newButtonsState);
  };

  // Dropdown Options
  const appOptions: DropdownOption<string>[] = useMemo(() => {
    const list: DropdownOption<string>[] = applications.map((a) => ({
      label: a.name,
      value: a.appId
    }));

    // If selectedAppId is set (especially in Edit mode or legacy data), ensure it always exists in options so it binds properly
    if (selectedAppId && !list.some((opt) => opt.value === selectedAppId)) {
      let dynamicLabel = `Application (${selectedAppId})`;
      if (selectedAppId === 'GLOBAL' || selectedAppId === 'COMMON') {
        dynamicLabel = 'Global / Common (All Apps)';
      } else {
        const found = applications.find(
          (a) => a.appId === selectedAppId || a.name.toLowerCase().includes(selectedAppId.toLowerCase())
        );
        if (found) dynamicLabel = found.name;
      }
      list.unshift({ label: dynamicLabel, value: selectedAppId });
    }

    return list;
  }, [applications, selectedAppId]);

  const templateOptions: DropdownOption<string>[] = useMemo(() => {
    const opts: DropdownOption<string>[] = filteredTemplates.map((t) => ({
      label: t.name,
      value: t.name,
      subLabel: `${t.category} • ${t.language}${t.status === 'PENDING' ? ' • PENDING' : ''}`
    }));

    // If selectedTemplateName is set (especially in Edit mode), ensure it always exists in options so it binds properly
    if (selectedTemplateName && !opts.some((opt) => opt.value === selectedTemplateName)) {
      opts.unshift({
        label: selectedTemplateName,
        value: selectedTemplateName,
        subLabel: currentTemplate
          ? `${currentTemplate.category} • ${currentTemplate.language}`
          : 'Linked Meta Template'
      });
    }

    return opts;
  }, [filteredTemplates, selectedTemplateName, currentTemplate]);

  const headerTypeOptions: DropdownOption<string>[] = useMemo(
    () => [
      { label: 'None (Plain Text Message)', value: 'NONE' },
      { label: 'Text Header', value: 'TEXT' },
      { label: 'Image Header', value: 'IMAGE' },
      { label: 'Document / PDF Header', value: 'DOCUMENT' },
      { label: 'Video Header', value: 'VIDEO' }
    ],
    []
  );

  // ---------------------------------------------------------------------------
  // Drawer Open / Close for Node at path
  // ---------------------------------------------------------------------------
  const handleOpenDrawerForPath = (path: number[]) => {
    const node = getNodeAtPath(buttonsState, path);
    if (!node) return;

    setIsEditingFallback(false);
    setActiveButtonPath(path);
    setActiveButtonLabel(node.buttonText);

    if (node.subTemplate) {
      if (node.subTemplate.linkedTemplateName) {
        setDrawerResponseMode('LINKED_TEMPLATE');
        setDrawerLinkedTemplateName(node.subTemplate.linkedTemplateName);
      } else {
        setDrawerResponseMode('CUSTOM');
        setDrawerLinkedTemplateName(null);
      }
      setDrawerHeaderType(node.subTemplate.headerType || 'NONE');
      setDrawerHeaderText(node.subTemplate.headerText || '');
      setDrawerHeaderMediaUrl(node.subTemplate.headerMediaUrl || '');
      setDrawerBodyText(node.subTemplate.bodyText || '');
      setDrawerFooterText(node.subTemplate.footerText || '');
      setDrawerChildButtons(node.subTemplate.childButtons ? JSON.parse(JSON.stringify(node.subTemplate.childButtons)) : []);
      setDrawerSampleVariables(node.subTemplate.sampleVariables ? { ...node.subTemplate.sampleVariables } : {});
    } else {
      setDrawerResponseMode('CUSTOM');
      setDrawerLinkedTemplateName(null);
      setDrawerHeaderType('NONE');
      setDrawerHeaderText('');
      setDrawerHeaderMediaUrl('');
      setDrawerBodyText('');
      setDrawerFooterText('');
      setDrawerChildButtons([]);
      setDrawerSampleVariables({});
    }

    setDrawerOpen(true);
  };

  // ---------------------------------------------------------------------------
  // Drawer Open for Standalone Fallback Response Template
  // ---------------------------------------------------------------------------
  const handleOpenFallbackDrawer = () => {
    setIsEditingFallback(true);
    setDrawerResponseMode('CUSTOM');
    setDrawerLinkedTemplateName(null);
    setActiveButtonPath(null);
    setActiveButtonLabel('Standalone Fallback Response Template');

    if (fallbackTemplate) {
      setDrawerHeaderType(fallbackTemplate.headerType || 'NONE');
      setDrawerHeaderText(fallbackTemplate.headerText || '');
      setDrawerHeaderMediaUrl(fallbackTemplate.headerMediaUrl || '');
      setDrawerBodyText(fallbackTemplate.bodyText || '');
      setDrawerFooterText(fallbackTemplate.footerText || '');
      setDrawerChildButtons(fallbackTemplate.childButtons ? JSON.parse(JSON.stringify(fallbackTemplate.childButtons)) : []);
      setDrawerSampleVariables(fallbackTemplate.sampleVariables ? { ...fallbackTemplate.sampleVariables } : {});
    } else {
      setDrawerHeaderType('NONE');
      setDrawerHeaderText('');
      setDrawerHeaderMediaUrl('');
      setDrawerBodyText(
        fallbackMessage ||
          '👋 Hello! Thanks for messaging us. To assist you immediately, please tap one of the options above, or contact our helpline.'
      );
      setDrawerFooterText('');
      setDrawerChildButtons([]);
      setDrawerSampleVariables({});
    }

    setDrawerOpen(true);
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setIsEditingFallback(false);
    setActiveButtonPath(null);
    setActiveButtonLabel('');
  };

  // Apply response from drawer to flow
  const handleApplySubTemplate = () => {
    if (!isEditingFallback && drawerResponseMode === 'LINKED_TEMPLATE') {
      if (!drawerLinkedTemplateName) {
        toast.error('Please select an approved Meta template to trigger.');
        return;
      }

      const matchedFlow = allFlows.find((f) => f.metaTemplateName === drawerLinkedTemplateName);

      // Store ONLY the reference (linkedTemplateName & linkedFlowId) without duplicating template body/buttons
      const linkedSubTemplate: SubTemplate = {
        headerType: 'NONE',
        linkedTemplateName: drawerLinkedTemplateName,
        linkedFlowId: matchedFlow?._id,
        childButtons: [],
        variables: [],
        sampleVariables: {}
      };

      if (activeButtonPath) {
        setButtonsState((prev) => updateSubTemplateAtPath(prev, activeButtonPath, linkedSubTemplate));
        toast.success(`Linked template "${drawerLinkedTemplateName}" to "${activeButtonLabel}"!`);
      }
      handleCloseDrawer();
      return;
    }

    if (!drawerBodyText.trim()) {
      toast.error('Response message body cannot be empty.');
      return;
    }

    // Filter sampleVariables to keep valid keys
    const cleanedSamples: Record<string, string> = {};
    detectedVariables.forEach((key) => {
      if (drawerSampleVariables[key] !== undefined && drawerSampleVariables[key].trim() !== '') {
        cleanedSamples[key] = drawerSampleVariables[key].trim();
      }
    });

    const updatedSubTemplate: SubTemplate = {
      headerType: drawerHeaderType,
      headerText: drawerHeaderType === 'TEXT' ? drawerHeaderText.trim() : undefined,
      headerMediaUrl:
        ['IMAGE', 'DOCUMENT', 'VIDEO'].includes(drawerHeaderType) ? drawerHeaderMediaUrl.trim() : undefined,
      bodyText: drawerBodyText.trim(),
      footerText: drawerFooterText.trim() || undefined,
      childButtons: drawerChildButtons,
      variables: detectedVariables,
      sampleVariables: cleanedSamples
    };

    if (isEditingFallback) {
      setFallbackTemplate(updatedSubTemplate);
      setFallbackMessage(updatedSubTemplate.bodyText || '');
      toast.success('Standalone Fallback Response Template updated!');
    } else if (activeButtonPath) {
      setButtonsState((prev) => updateSubTemplateAtPath(prev, activeButtonPath, updatedSubTemplate));
      toast.success(`Response template attached to "${activeButtonLabel}"!`);
    }

    handleCloseDrawer();
  };

  // Detach response at ANY path
  const handleDetachForPath = async (path: number[], label: string) => {
    const result = await Swal.fire({
      title: 'Detach Response?',
      text: `Are you sure you want to remove the response template linked to "${label}"? Any downstream replies will also be detached.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Detach',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      setButtonsState((prev) => updateSubTemplateAtPath(prev, path, undefined));
      toast.info(`Response detached from "${label}".`);
    }
  };

  // Remove Fallback Template
  const handleRemoveFallbackTemplate = async () => {
    const result = await Swal.fire({
      title: 'Remove Fallback Template?',
      text: 'Are you sure you want to remove the standalone fallback template from this pack?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--danger)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: 'Yes, Remove',
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (result.isConfirmed) {
      setFallbackTemplate(undefined);
      toast.info('Fallback template removed.');
    }
  };

  // ---------------------------------------------------------------------------
  // Child Buttons Management (in Drawer)
  // ---------------------------------------------------------------------------
  const handleAddChildButton = () => {
    if (drawerChildButtons.length >= 3) {
      toast.error('Maximum of 3 action buttons allowed per response.');
      return;
    }

    setDrawerChildButtons((prev) => [
      ...prev,
      {
        buttonId: `child_${Date.now()}_${prev.length}`,
        buttonText: 'Quick Reply',
        actionType: 'QUICK_REPLY'
      }
    ]);
  };

  const handleUpdateChildButton = (index: number, updates: Partial<SubTemplateButton>) => {
    setDrawerChildButtons((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...updates };
      return copy;
    });
  };

  const handleRemoveChildButton = (index: number) => {
    setDrawerChildButtons((prev) => prev.filter((_, i) => i !== index));
  };

  // ---------------------------------------------------------------------------
  // Save Flow Handlers (Publish vs Draft)
  // ---------------------------------------------------------------------------
  const handleSave = async (isDraft: boolean) => {
    if (!flowName.trim() || flowName.trim().length < 3) {
      toast.error('Please provide a valid Flow Name (minimum 3 characters).');
      return;
    }

    if (!selectedAppId) {
      toast.error('Please select an Application for this flow.');
      return;
    }

    if (!selectedTemplateName) {
      toast.error('Please select a Meta Template to anchor this interactive flow.');
      return;
    }

    const configuredCount = buttonsState.filter((b) => Boolean(b.subTemplate)).length;
    if (!isDraft && buttonsState.length > 0 && configuredCount === 0) {
      Swal.fire({
        title: 'Incomplete Bot Flow',
        text: 'Please attach an automated response template to at least one button before publishing, or save this flow as a Draft.',
        icon: 'warning',
        confirmButtonColor: 'var(--primary)',
        confirmButtonText: 'Understood',
        background: 'var(--bg-surface)',
        color: 'var(--text-primary)'
      });
      return;
    }

    try {
      if (isDraft) setSavingDraft(true);
      else setSaving(true);

      const payload: CreateBotFlowPayload | UpdateBotFlowPayload = {
        name: flowName.trim(),
        description: description.trim() || undefined,
        applicationId: selectedAppId,
        metaTemplateName: selectedTemplateName,
        metaTemplateCategory: currentTemplate?.category || 'UTILITY',
        category: currentTemplate?.category || 'UTILITY',
        fallbackMessage: fallbackMessage.trim() || fallbackTemplate?.bodyText || undefined,
        fallbackTemplate: fallbackTemplate || undefined,
        buttons: buttonsState,
        status: isDraft ? 'DRAFT' : 'ACTIVE',
        isDraft,
        isActive: true
      };

      if (isEditing && initialFlow?._id) {
        await botFlowService.updateBotFlow(initialFlow._id, payload);
        toast.success(`Bot flow "${flowName}" updated successfully!`);
      } else {
        await botFlowService.createBotFlow(payload as CreateBotFlowPayload);
        toast.success(`Bot flow "${flowName}" created successfully!`);
      }

      onSaved();
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      toast.error('Failed to save bot flow', { description: msg });
    } finally {
      setSaving(false);
      setSavingDraft(false);
    }
  };

  // Confirm leave if user has unsaved input
  const handleBackWithConfirm = () => {
    if (buttonsState.some((b) => Boolean(b.subTemplate)) || flowName.trim()) {
      Swal.fire({
        title: 'Exit Flow Studio?',
        text: 'Any unsaved changes on the canvas will be discarded.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: 'var(--danger)',
        cancelButtonColor: 'var(--neutral)',
        confirmButtonText: 'Discard & Exit',
        cancelButtonText: 'Stay on Canvas',
        background: 'var(--bg-surface)',
        color: 'var(--text-primary)'
      }).then((result) => {
        if (result.isConfirmed) {
          onBack();
        }
      });
    } else {
      onBack();
    }
  };

  // Helper variables for Column 1 Root Template Card preview
  const rootHeaderComp = currentTemplate?.components?.find((c) => c.type === 'HEADER');
  const rootBodyComp = currentTemplate?.components?.find((c) => c.type === 'BODY');
  const rootFooterComp = currentTemplate?.components?.find((c) => c.type === 'FOOTER');

  const configuredSubTemplates = buttonsState.filter((b) => Boolean(b.subTemplate));

  // ---------------------------------------------------------------------------
  // Interactive Simulator Logic
  // ---------------------------------------------------------------------------
  const handleResetSimulator = useCallback(() => {
    if (!currentTemplate) return;

    let rootHeaderText = rootHeaderComp?.text;
    if (rootHeaderText && rootHeaderComp?.example?.header_text?.[0]) {
      rootHeaderComp.example.header_text.forEach((val, idx) => {
        rootHeaderText = rootHeaderText?.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), val);
      });
    }

    let rootBody = rootBodyComp?.text || '';
    if (rootBodyComp?.example?.body_text?.[0]) {
      rootBodyComp.example.body_text[0].forEach((val, idx) => {
        rootBody = rootBody.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), val);
      });
    }

    const initialMsg: SimMessage = {
      id: 'msg_root_' + Date.now(),
      sender: 'bot',
      headerType: rootHeaderComp?.format as any,
      headerText: rootHeaderText,
      headerMediaUrl: rootHeaderComp?.example?.header_handle?.[0],
      bodyText: rootBody,
      footerText: rootFooterComp?.text,
      buttons: buttonsState.map((b) => ({
        text: b.buttonText,
        buttonType: b.buttonType,
        actionType: b.actionType,
        subTemplate: b.subTemplate
      })),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setSimMessages([initialMsg]);
    setSimInputText('');
  }, [currentTemplate, rootHeaderComp, rootBodyComp, rootFooterComp, buttonsState]);

  const handleOpenSimulator = () => {
    handleResetSimulator();
    setSimulatorOpen(true);
  };
  void handleOpenSimulator;
  void Smartphone;

  useEffect(() => {
    if (autoOpenSimulator && currentTemplate && !didAutoOpenSim) {
      setDidAutoOpenSim(true);
      handleResetSimulator();
      setSimulatorOpen(true);
    }
  }, [autoOpenSimulator, currentTemplate, didAutoOpenSim, handleResetSimulator]);

  const handleSimButtonClick = (btn: {
    text: string;
    buttonType?: string;
    actionType?: string;
    subTemplate?: SubTemplate;
    url?: string;
    phone?: string;
  }) => {
    // 1. User bubble
    const userMsg: SimMessage = {
      id: 'sim_user_' + Date.now(),
      sender: 'user',
      bodyText: btn.text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setSimMessages((prev) => [...prev, userMsg]);

    // 2. Action routing (supports live Meta Template sync + linked Bot Flows)
    if (btn.subTemplate) {
      const st = btn.subTemplate;
      const liveTpl = st.linkedTemplateName
        ? approvedTemplates.find((t) => t.name === st.linkedTemplateName)
        : undefined;
      const linkedFlow = st.linkedTemplateName
        ? allFlows.find((f) => f.metaTemplateName === st.linkedTemplateName)
        : undefined;

      const resolvedHeaderType: SubTemplateHeaderType = liveTpl
        ? ((liveTpl.components?.find((c) => c.type === 'HEADER')?.format as SubTemplateHeaderType) || 'NONE')
        : st.headerType;
      const resolvedHeaderText = liveTpl
        ? liveTpl.components?.find((c) => c.type === 'HEADER')?.text
        : st.headerText;
      const resolvedBodyText = liveTpl
        ? liveTpl.components?.find((c) => c.type === 'BODY')?.text || st.bodyText || ''
        : st.bodyText || '';
      const resolvedFooterText = liveTpl
        ? liveTpl.components?.find((c) => c.type === 'FOOTER')?.text
        : st.footerText;

      const liveButtons: SubTemplateButton[] = liveTpl
        ? (liveTpl.components?.find((c) => c.type === 'BUTTONS')?.buttons || [])
            .filter((b) => b.type === 'QUICK_REPLY')
            .slice(0, 3)
            .map((b, idx) => ({
              buttonId: `live_qr_${idx}`,
              buttonText: b.text.slice(0, 20),
              actionType: 'QUICK_REPLY' as const
            }))
        : st.childButtons || [];

      const baseButtons =
        liveButtons.length > 0
          ? liveButtons.map((cb) => {
              const linkedBtn = linkedFlow?.buttons?.find((b) => b.buttonText === cb.buttonText);
              return {
                text: cb.buttonText,
                actionType: cb.actionType,
                subTemplate: cb.subTemplate ?? linkedBtn?.subTemplate,
                url: undefined,
                phone: undefined
              };
            })
          : (linkedFlow?.buttons || []).map((lb) => ({
              text: lb.buttonText,
              buttonType: lb.buttonType,
              actionType: lb.actionType,
              subTemplate: lb.subTemplate,
              url: lb.targetUrl,
              phone: lb.targetPhone
            }));

      const liveExampleVars: Record<string, string> = {};
      const liveBodyExample = liveTpl?.components?.find((c) => c.type === 'BODY')?.example?.body_text?.[0];
      if (Array.isArray(liveBodyExample)) {
        liveBodyExample.forEach((val, idx) => {
          if (val) liveExampleVars[String(idx + 1)] = val;
        });
      }
      const mergedSamples = { ...liveExampleVars, ...(st.sampleVariables || {}) };

      const botMsg: SimMessage = {
        id: 'sim_bot_' + Date.now(),
        sender: 'bot',
        headerType: resolvedHeaderType,
        headerText: resolvedHeaderText
          ? renderWithSampleValues(resolvedHeaderText, mergedSamples)
          : undefined,
        headerMediaUrl:
          st.headerMediaUrl ||
          liveTpl?.components?.find((c) => c.type === 'HEADER')?.example?.header_handle?.[0],
        bodyText: renderWithSampleValues(resolvedBodyText, mergedSamples),
        footerText: resolvedFooterText,
        buttons: baseButtons,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setTimeout(() => {
        setSimMessages((prev) => [...prev, botMsg]);
      }, 250);
    } else if (btn.actionType === 'URL' || btn.buttonType === 'URL') {
      toast.info(`🌐 Simulator: Navigating to website "${btn.url || 'https://'}"`);
    } else if (btn.actionType === 'CALL' || btn.buttonType === 'PHONE_NUMBER') {
      toast.info(`📞 Simulator: Calling phone number "${btn.phone || '+91...'}"`);
    } else {
      toast.warning(`🔘 Button "${btn.text}" clicked, but no response template is attached yet.`);
    }
  };

  const handleSimSendInput = (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInputText.trim()) return;

    const userMsg: SimMessage = {
      id: 'sim_user_manual_' + Date.now(),
      sender: 'user',
      bodyText: simInputText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setSimMessages((prev) => [...prev, userMsg]);
    setSimInputText('');

    // Automated response: triggers the Standalone Fallback Response Template!
    setTimeout(() => {
      if (fallbackTemplate) {
        const botFallbackMsg: SimMessage = {
          id: 'sim_bot_fallback_' + Date.now(),
          sender: 'bot',
          headerType: fallbackTemplate.headerType,
          headerText: fallbackTemplate.headerText,
          headerMediaUrl: fallbackTemplate.headerMediaUrl,
          bodyText: renderWithSampleValues(fallbackTemplate.bodyText || '', fallbackTemplate.sampleVariables || {}),
          footerText: fallbackTemplate.footerText,
          buttons: (fallbackTemplate.childButtons || []).map((cb) => ({
            text: cb.buttonText,
            actionType: cb.actionType,
            subTemplate: cb.subTemplate,
            url: cb.targetUrl,
            phone: cb.targetPhone
          })),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setSimMessages((prev) => [...prev, botFallbackMsg]);
      } else {
        const defaultFallback: SimMessage = {
          id: 'sim_bot_fallback_default_' + Date.now(),
          sender: 'bot',
          bodyText:
            fallbackMessage ||
            '👋 Hello! Thanks for messaging. To assist you immediately, please tap one of the interactive options above, or contact our support team.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setSimMessages((prev) => [...prev, defaultFallback]);
      }
    }, 300);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
      {/* ========================================================================= */}
      {/* Top Configuration & Actions Bar */}
      {/* ========================================================================= */}
      <div className="flow-builder-topbar">
        {/* Left: Back button & Flow Name Input */}
        <div className="flow-builder-topbar-left">
          <Button
            variant="outline"
            size="sm"
            icon={<ArrowLeft size={15} />}
            onClick={handleBackWithConfirm}
            title="Return to Flow Catalog"
          >
            Catalog
          </Button>

          <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <Input
              placeholder="Flow Name (e.g., Matrimony 24h Welcome Flow)"
              value={flowName}
              onChange={(e) => setFlowName(e.target.value)}
              style={{ fontWeight: 600 }}
            />
            <Input
              placeholder="Description (Optional notes)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ fontSize: '11px', height: '28px' }}
            />
          </div>
        </div>

        {/* Middle: Application (Disabled in Edit) and Meta Template Dropdowns */}
        <div className="flow-builder-topbar-mid">
          <div style={{ flex: '1 1 180px', minWidth: '150px' }}>
            <Dropdown
              options={appOptions}
              value={selectedAppId}
              onChange={handleSelectApplication}
              placeholder="Select Application..."
              disabled={isEditing}
            />
          </div>

          <div style={{ flex: '1 1 240px', minWidth: '200px' }}>
            <Dropdown
              options={templateOptions}
              value={selectedTemplateName}
              onChange={handleSelectTemplate}
              placeholder={!selectedAppId ? 'Select Application first...' : 'Select Meta Template...'}
              disabled={isEditing || !selectedAppId}
              loading={loadingTemplates}
            />
          </div>
        </div>

        {/* Right: API Code, Simulator, Draft, Save Flow */}
        <div className="flow-builder-topbar-right">
          {currentTemplate && (
            <>
              <Button
                variant="outline"
                size="sm"
                icon={<Code2 size={15} />}
                onClick={() => setApiCodeOpen(true)}
                title="View External API Code & Live Bot Callback Webhook Schema"
              >
                API Code
              </Button>

              {/*
              <Button
                variant="outline"
                size="sm"
                icon={<Smartphone size={15} />}
                onClick={handleOpenSimulator}
                title="Test interactive chat simulator with default variables and button clicks"
              >
                Interactive Preview
              </Button>
              */}
            </>
          )}

          <Button
            variant="outline"
            size="sm"
            icon={<FileCode2 size={15} />}
            onClick={() => handleSave(true)}
            loading={savingDraft}
            disabled={saving}
          >
            Save Draft
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={<Save size={15} />}
            onClick={() => handleSave(false)}
            loading={saving}
            disabled={savingDraft}
          >
            Save Flow
          </Button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Dotted Flow Studio Canvas */}
      {/* ========================================================================= */}
      <div className="flow-canvas">
        {!selectedTemplateName || !currentTemplate ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '440px',
              textAlign: 'center',
              gap: '12px'
            }}
          >
            <MessageSquareCode size={48} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              {!selectedAppId ? 'Select an Application Above' : 'Select a Meta Approved Template'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '440px', margin: 0 }}>
              {!selectedAppId
                ? 'Please choose an Application first to filter and select its associated official Meta templates.'
                : 'Pick an approved template from the dropdown above to construct its 24-hour interactive reply tree and standalone fallback template.'}
            </p>
          </div>
        ) : (
          <>
            {/* =================================================================== */}
            {/* Standalone Fallback Response Template Card */}
            {/* =================================================================== */}
            <div className="flow-fallback-template-section">
              <div className="flow-fallback-card">
                <div className="flow-fallback-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '20px' }}>🔄</span>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Standalone Fallback Response Template
                        </span>
                        <Badge variant="warning" size="sm">
                          Fallback for Unrecognized Manual Input
                        </Badge>
                      </div>
                      <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Triggered automatically when a WhatsApp user types manual free-text instead of tapping interactive buttons.
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {fallbackTemplate ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Pencil size={12} />}
                          onClick={handleOpenFallbackDrawer}
                        >
                          Edit Fallback
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 size={13} />}
                          style={{ color: 'var(--danger)' }}
                          onClick={handleRemoveFallbackTemplate}
                          title="Remove Fallback Template"
                        >
                          Remove
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Plus size={13} />}
                        onClick={handleOpenFallbackDrawer}
                      >
                        Configure Fallback Template
                      </Button>
                    )}
                  </div>
                </div>

                {/* Preview of Fallback Template */}
                {fallbackTemplate ? (
                  <div className="flow-fallback-preview-body">
                    {fallbackTemplate.headerType !== 'NONE' && (
                      <div
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: 'var(--warning)',
                          padding: '3px 8px',
                          background: 'var(--warning-light)',
                          borderRadius: '4px',
                          display: 'inline-block'
                        }}
                      >
                        Header ({fallbackTemplate.headerType}):{' '}
                        {fallbackTemplate.headerText || fallbackTemplate.headerMediaUrl || ''}
                      </div>
                    )}

                    <div
                      style={{
                        fontSize: '12.5px',
                        color: 'var(--text-primary)',
                        lineHeight: 1.45,
                        whiteSpace: 'pre-wrap',
                        background: 'var(--bg-page)',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)'
                      }}
                    >
                      {renderFormattedBodyText(fallbackTemplate.bodyText || '', fallbackTemplate.sampleVariables)}
                    </div>

                    {fallbackTemplate.footerText && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {fallbackTemplate.footerText}
                      </div>
                    )}

                    {fallbackTemplate.childButtons && fallbackTemplate.childButtons.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                        {fallbackTemplate.childButtons.map((cb, idx) => (
                          <span key={idx} className="flow-child-button-pill" style={{ fontSize: '11px' }}>
                            {cb.actionType === 'QUICK_REPLY' && <span style={{ color: 'var(--accent)' }}>🔘</span>}
                            {cb.actionType === 'URL' && <Globe size={11} style={{ color: 'var(--info)' }} />}
                            {cb.actionType === 'CALL' && <Phone size={11} style={{ color: 'var(--success)' }} />}
                            <span>{cb.buttonText}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic', padding: '6px 0' }}>
                    No standalone fallback template configured yet. Click "Configure Fallback Template" to define the automated response when a customer types manual text.
                  </div>
                )}
              </div>
            </div>

            {/* =================================================================== */}
            {/* Horizontal Right-Scrollable Flow Tree: Root Card -> Connected Nodes */}
            {/* =================================================================== */}
            <div className="flow-canvas-columns">
              {/* COLUMN 1: Root Trigger Card (Selected Meta Template) */}
              <div className="flow-h-card-slot">
                <div className="flow-root-card">
                <div className="flow-root-card-header">
                  <span className="flow-root-card-title">
                    <MessageSquareCode size={16} style={{ color: 'var(--primary)' }} />
                    Root Trigger Template
                  </span>
                  <Badge variant={currentTemplate.category === 'UTILITY' ? 'info' : 'primary'} size="sm">
                    {currentTemplate.category}
                  </Badge>
                </div>

                {/* Template Name & Language */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                    {currentTemplate.name}
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {currentTemplate.language}
                  </span>
                </div>

                {/* Template Content Preview Box */}
                <div className="flow-template-preview-box">
                  {rootHeaderComp && (
                    <div className="flow-template-header-text">
                      [{rootHeaderComp.format || 'HEADER'}] {rootHeaderComp.text || ''}
                    </div>
                  )}
                  <div className="flow-template-body-text">
                    {rootBodyComp?.text || 'No body text provided.'}
                  </div>
                  {rootFooterComp?.text && (
                    <div className="flow-template-footer-text">
                      {rootFooterComp.text}
                    </div>
                  )}
                </div>

                {/* Meta Template Buttons List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                  <div className="flow-buttons-list-title">
                    Template Buttons ({buttonsState.length})
                  </div>

                  {buttonsState.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic', padding: '10px 0' }}>
                      This Meta template has no buttons defined. Interactive 24-hour reply trees require templates with quick reply buttons.
                    </div>
                  ) : (
                    buttonsState.map((btn, idx) => {
                      const isQuickReply = btn.buttonType === 'QUICK_REPLY' || !btn.buttonType;
                      const isConfigured = Boolean(btn.subTemplate);

                      return (
                        <div
                          key={idx}
                          className={`flow-button-trigger-row ${isConfigured ? 'configured' : ''}`}
                        >
                          <div className="flow-button-text-pill">
                            <span style={{ color: 'var(--primary)' }}>
                              {btn.buttonType === 'URL'
                                ? '🌐'
                                : btn.buttonType === 'PHONE_NUMBER'
                                ? '📞'
                                : btn.buttonType === 'COPY_CODE'
                                ? '📋'
                                : '🔘'}
                            </span>
                            <span>{btn.buttonText}</span>
                            {!isQuickReply && (
                              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginLeft: '4px' }}>
                                ({btn.buttonType === 'URL' ? 'URL Link' : btn.buttonType === 'PHONE_NUMBER' ? 'Phone Dialer' : 'Copy Code'})
                              </span>
                            )}
                          </div>

                          <div>
                            {isQuickReply ? (
                              isConfigured ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <Badge variant="success" size="sm" dot>
                                    Linked
                                  </Badge>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    icon={<Pencil size={12} />}
                                    onClick={() => handleOpenDrawerForPath([idx])}
                                    title="Edit Response Template"
                                  >
                                    Edit
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  icon={<Plus size={13} />}
                                  onClick={() => handleOpenDrawerForPath([idx])}
                                  title="Attach Automated Response"
                                >
                                  Add Reply
                                </Button>
                              )
                            ) : (
                              <Badge variant="neutral" size="sm">
                                {btn.buttonType === 'URL' ? 'Meta URL' : btn.buttonType === 'PHONE_NUMBER' ? 'Meta Call' : 'Meta Code'}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                </div>
              </div>

              <div className="flow-h-connector">
                <div className="flow-h-connector-line" />
              </div>

              {/* =================================================================== */}
              {/* Connected Horizontal Sub-Templates Tree (Scrolls Right)             */}
              {/* =================================================================== */}
              <div className="flow-subtemplates-column">
                {configuredSubTemplates.length === 0 ? (
                  <div className="flow-h-card-slot">
                    <div className="flow-subtemplates-placeholder">
                      <GitFork size={36} style={{ color: 'var(--primary)' }} />
                      <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                        No Response Templates Linked Yet
                      </h4>
                      <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', maxWidth: '320px', margin: 0 }}>
                        Click <strong>[+ Add Reply]</strong> on any <strong>QUICK_REPLY</strong> button on the left card to branch its automated response to the right.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flow-h-children-col">
                    {buttonsState.map((btn, idx) => {
                      if (!btn.subTemplate) return null;

                      return (
                        <CanvasResponseNode
                          key={idx}
                          subTemplate={btn.subTemplate}
                          parentButtonText={btn.buttonText}
                          path={[idx]}
                          level={1}
                          allFlows={allFlows}
                          approvedTemplates={approvedTemplates}
                          onEdit={handleOpenDrawerForPath}
                          onDetach={handleDetachForPath}
                          onAddReply={handleOpenDrawerForPath}
                          onOpenLinkedFlow={onOpenLinkedFlow}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Slide-Over Drawer: Response Message & Variables Builder */}
      {/* ========================================================================= */}
      {drawerOpen && (
        <>
          {/* Backdrop */}
          <div className="flow-drawer-backdrop" onClick={handleCloseDrawer} />

          {/* Drawer Panel */}
          <div className="flow-drawer" role="dialog" aria-modal="true">
            {/* Header */}
            <div className="flow-drawer-header">
              <div className="flow-drawer-title-group">
                <h3 className="flow-drawer-title">
                  {isEditingFallback
                    ? 'Configure Fallback Response Template'
                    : `Configure Response: "${activeButtonLabel}"`}
                </h3>
                <p className="flow-drawer-subtitle">
                  {isEditingFallback
                    ? 'Define the automated message and actions sent when a customer types manual text.'
                    : 'Define the automated 24-hour WhatsApp response when the user taps this button.'}
                </p>
              </div>

              <button
                type="button"
                className="btn-icon"
                onClick={handleCloseDrawer}
                title="Close Drawer"
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Split Body: Left Form + Right Live WhatsApp Phone Preview */}
            <div className="flow-split-body">
              <div className="flow-split-form custom-scrollbar">
                {/* Response Mode Switcher (Custom vs Trigger Approved Meta Template) */}
                {!isEditingFallback && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Response Action Mode
                    </label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button
                        type="button"
                        variant={drawerResponseMode === 'CUSTOM' ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => setDrawerResponseMode('CUSTOM')}
                      >
                        Custom Sub-Template
                      </Button>
                      <Button
                        type="button"
                        variant={drawerResponseMode === 'LINKED_TEMPLATE' ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => setDrawerResponseMode('LINKED_TEMPLATE')}
                      >
                        Meta Template
                      </Button>
                    </div>
                  </div>
                )}

                {!isEditingFallback && drawerResponseMode === 'LINKED_TEMPLATE' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Select Meta Template <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <Dropdown
                        options={approvedTemplates
                          .filter((t) => t.name !== selectedTemplateName)
                          .map((t) => ({
                            label: `${t.name} (${t.category}${t.status === 'PENDING' ? ' • PENDING' : ''})`,
                            value: t.name
                          }))}
                        value={drawerLinkedTemplateName}
                        onChange={(val) => setDrawerLinkedTemplateName(val)}
                        placeholder="Choose a Meta template (Approved or Pending)..."
                        searchable
                      />
                    </div>

                    {drawerLinkedTemplateName && (() => {
                      const matchedFlow = allFlows.find((f) => f.metaTemplateName === drawerLinkedTemplateName);
                      return matchedFlow ? (
                        <div
                          style={{
                            padding: '12px 14px',
                            borderRadius: '8px',
                            backgroundColor: 'var(--primary-light)',
                            border: '1px solid var(--primary-border)',
                            fontSize: '12px',
                            color: 'var(--text-primary)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                          }}
                        >
                          <div>
                            <strong>Existing Bot Flow Found:</strong> "{matchedFlow.name}"
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                            Its configured replies will appear connected on the canvas. Use "Edit Original" on the canvas to update that flow directly (syncs everywhere).
                          </div>
                          {onOpenLinkedFlow && (
                            <div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                icon={<Pencil size={12} />}
                                onClick={() => {
                                  handleCloseDrawer();
                                  onOpenLinkedFlow(matchedFlow);
                                }}
                              >
                                Open & Edit Original Flow
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '10px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'var(--table-header-bg)',
                            border: '1px solid var(--border)',
                            fontSize: '12px',
                            color: 'var(--text-muted)'
                          }}
                        >
                          No Bot Flow exists for "{drawerLinkedTemplateName}" yet. This button will dispatch the approved Meta template directly.
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <>
              {/* Header Type */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Message Header (Optional)
                </label>
                <Dropdown
                  options={headerTypeOptions}
                  value={drawerHeaderType}
                  onChange={(val) => setDrawerHeaderType((val as SubTemplateHeaderType) || 'NONE')}
                  placeholder="Select Header Format"
                  clearable={false}
                />
              </div>

              {/* Text Header Input (Variables allowed) */}
              {drawerHeaderType === 'TEXT' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Header Text (Max 60 chars, variables like {'{{1}}'} supported)
                  </label>
                  <Input
                    placeholder="e.g. Welcome {{1}}! Special Offer"
                    maxLength={60}
                    value={drawerHeaderText}
                    onChange={(e) => setDrawerHeaderText(e.target.value)}
                  />
                </div>
              )}

              {/* Media URL Input (Customizable dynamically via API per recipient) */}
              {['IMAGE', 'DOCUMENT', 'VIDEO'].includes(drawerHeaderType) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Media URL ({drawerHeaderType}) - Sample / Default
                    </label>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Customizable per recipient via API
                    </span>
                  </div>
                  <Input
                    placeholder="https://images.unsplash.com/photo-... or https://api.domain.com/files/{{1}}.pdf"
                    value={drawerHeaderMediaUrl}
                    onChange={(e) => setDrawerHeaderMediaUrl(e.target.value)}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Sample media file for preview. Developers can override this URL dynamically when triggering this flow.
                  </span>
                </div>
              )}

              {/* Body Textarea (Variables like {{1}}, {{2}} supported) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Response Message Body <span style={{ color: 'var(--danger)' }}>*</span>
                  </label>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {drawerBodyText.length} / 1024
                  </span>
                </div>
                <textarea
                  className="input-field"
                  placeholder="Type the message that WhatsApp will send automatically. Use {{1}}, {{2}}, etc. for dynamic variables..."
                  rows={6}
                  maxLength={1024}
                  value={drawerBodyText}
                  onChange={(e) => setDrawerBodyText(e.target.value)}
                  style={{
                    width: '100%',
                    resize: 'vertical',
                    fontSize: '13px',
                    lineHeight: 1.5,
                    padding: '10px 12px'
                  }}
                />
              </div>

              {/* Dynamic Variables & Sample Values Section */}
              {detectedVariables.length > 0 && (
                <div className="flow-variables-box">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={14} style={{ color: 'var(--primary)' }} />
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Detected Variables ({detectedVariables.length})
                      </span>
                    </div>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      Enter sample values for payload preview & API reference
                    </span>
                  </div>

                  <div className="flow-variables-grid">
                    {detectedVariables.map((vKey) => (
                      <div key={vKey} className="flow-variable-field">
                        <span className="flow-variable-tag">
                          {'{{' + vKey + '}}'}
                        </span>
                        <Input
                          placeholder={`Sample value for {{${vKey}}}...`}
                          value={drawerSampleVariables[vKey] || ''}
                          onChange={(e) =>
                            setDrawerSampleVariables((prev) => ({
                              ...prev,
                              [vKey]: e.target.value
                            }))
                          }
                          style={{ fontSize: '11.5px', height: '30px' }}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Live Rendered Message Preview Box */}
                  <div className="flow-live-preview-box">
                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Live Message Preview (With Sample Values):
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.45
                      }}
                    >
                      {renderWithSampleValues(drawerBodyText, drawerSampleVariables)}
                    </div>
                  </div>
                </div>
              )}

              {/* Footer Text */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Footer Text (Optional, Max 60 chars)
                </label>
                <Input
                  placeholder="e.g. Verified Profile • TTM Matrimony"
                  maxLength={60}
                  value={drawerFooterText}
                  onChange={(e) => setDrawerFooterText(e.target.value)}
                />
              </div>

              {/* Child Action Buttons Builder */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Next Action Buttons ({drawerChildButtons.length}/3)
                  </label>
                  {drawerChildButtons.length < 3 && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Plus size={13} />}
                      onClick={handleAddChildButton}
                    >
                      Add Button
                    </Button>
                  )}
                </div>

                {drawerChildButtons.length === 0 ? (
                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--text-muted)',
                      fontStyle: 'italic',
                      padding: '12px',
                      border: '1px dashed var(--border)',
                      borderRadius: '8px',
                      textAlign: 'center'
                    }}
                  >
                    No next action buttons attached. Click "Add Button" to add Quick Reply buttons.
                  </div>
                ) : (
                  drawerChildButtons.map((child, cIdx) => (
                    <div key={child.buttonId || cIdx} className="child-button-editor-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            Button #{cIdx + 1}
                          </span>
                          <Badge variant="neutral" size="sm">
                            Quick Reply
                          </Badge>
                        </div>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleRemoveChildButton(cIdx)}
                          title="Remove Button"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--danger)',
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div>
                        <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Quick Reply Label (Max 20)</label>
                        <Input
                          placeholder="e.g. View Profiles"
                          maxLength={20}
                          value={child.buttonText}
                          onChange={(e) =>
                            handleUpdateChildButton(cIdx, {
                              buttonText: e.target.value,
                              actionType: 'QUICK_REPLY'
                            })
                          }
                        />
                      </div>

                      <div
                        style={{
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-surface)',
                          border: '1px dashed var(--border)',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          marginTop: '2px'
                        }}
                      >
                        🔘 <strong>Interactive Quick Reply:</strong> Apply this response, then click <strong>[+ Add Reply]</strong> directly on the canvas card to configure this button's automated response.
                      </div>
                    </div>
                  ))
                )}
              </div>
                  </>
                )}
              </div>

              {/* Right Column: Live WhatsApp Smartphone Preview */}
              <div className="flow-split-preview custom-scrollbar">
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Live WhatsApp Preview
                </div>

                {(() => {
                  const linkedTpl =
                    !isEditingFallback && drawerResponseMode === 'LINKED_TEMPLATE' && drawerLinkedTemplateName
                      ? approvedTemplates.find((t) => t.name === drawerLinkedTemplateName) || null
                      : null;

                  const previewHeaderType: SubTemplateHeaderType = linkedTpl
                    ? ((linkedTpl.components?.find((c) => c.type === 'HEADER')?.format as SubTemplateHeaderType) || 'NONE')
                    : drawerHeaderType;
                  const previewHeaderText = linkedTpl
                    ? linkedTpl.components?.find((c) => c.type === 'HEADER')?.text || ''
                    : drawerHeaderText;
                  const previewBodyText = linkedTpl
                    ? linkedTpl.components?.find((c) => c.type === 'BODY')?.text || ''
                    : drawerBodyText;
                  const previewFooterText = linkedTpl
                    ? linkedTpl.components?.find((c) => c.type === 'FOOTER')?.text || ''
                    : drawerFooterText;
                  const previewButtons = linkedTpl
                    ? (linkedTpl.components?.find((c) => c.type === 'BUTTONS')?.buttons || []).map((b, i) => ({
                        buttonId: `tpl-${i}`,
                        buttonText: b.text
                      }))
                    : drawerChildButtons;

                  return (
                    <div className="flow-phone-mockup">
                      <div className="flow-phone-header">
                        <Smartphone size={14} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {linkedTpl ? linkedTpl.name : activeButtonLabel || 'WhatsApp Business'}
                        </span>
                      </div>

                      <div className="flow-phone-chat-bg custom-scrollbar">
                        <div className="flow-phone-bubble">
                          {previewHeaderType === 'TEXT' && previewHeaderText.trim() && (
                            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                              {linkedTpl
                                ? previewHeaderText
                                : renderWithSampleValues(previewHeaderText, drawerSampleVariables)}
                            </div>
                          )}

                          {['IMAGE', 'DOCUMENT', 'VIDEO'].includes(previewHeaderType) && (
                            <div className="flow-phone-media-box">
                              {!linkedTpl && drawerHeaderMediaUrl.trim() && previewHeaderType === 'IMAGE' ? (
                                <img
                                  src={drawerHeaderMediaUrl.trim()}
                                  alt="Header Preview"
                                  style={{ width: '100%', maxHeight: '110px', objectFit: 'cover', borderRadius: '6px' }}
                                />
                              ) : (
                                <span>{previewHeaderType} Header</span>
                              )}
                            </div>
                          )}

                          <div
                            style={{
                              fontSize: '12.5px',
                              color: previewBodyText.trim() ? 'var(--text-primary)' : 'var(--text-muted)',
                              fontStyle: previewBodyText.trim() ? 'normal' : 'italic',
                              whiteSpace: 'pre-wrap',
                              lineHeight: 1.45
                            }}
                          >
                            {previewBodyText.trim()
                              ? linkedTpl
                                ? previewBodyText
                                : renderWithSampleValues(previewBodyText, drawerSampleVariables)
                              : linkedTpl
                              ? 'No body text in selected template.'
                              : 'Enter message body to preview...'}
                          </div>

                          {previewFooterText.trim() && (
                            <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                              {previewFooterText.trim()}
                            </div>
                          )}
                        </div>

                        {previewButtons.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {previewButtons.map((cb, idx) => (
                              <div key={cb.buttonId || idx} className="flow-phone-btn">
                                <span>{cb.buttonText || `Button ${idx + 1}`}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Footer */}
            <div className="flow-drawer-footer">
              <Button variant="outline" size="sm" onClick={handleCloseDrawer}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" icon={<Check size={14} />} onClick={handleApplySubTemplate}>
                {isEditingFallback ? 'Save Fallback Template' : 'Apply to Flow'}
              </Button>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* Interactive WhatsApp Smartphone Simulator Modal */}
      {/* ========================================================================= */}
      {simulatorOpen && (
        <div className="flow-simulator-backdrop" onClick={() => setSimulatorOpen(false)}>
          <div className="flow-simulator-modal" onClick={(e) => e.stopPropagation()}>
            {/* Phone Top Notch */}
            <div className="flow-simulator-notch" />

            {/* WhatsApp Header */}
            <div className="flow-simulator-header">
              <div className="flow-simulator-header-left">
                <div className="flow-simulator-avatar">
                  {currentTemplate?.name ? currentTemplate.name.charAt(0).toUpperCase() : 'W'}
                </div>
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#e9edef' }}>
                    TTM Automated Bot
                  </div>
                  <div style={{ fontSize: '11px', color: '#00a884', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#00a884', display: 'inline-block' }} />
                    Online • WhatsApp Cloud API
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleResetSimulator}
                  title="Reset Simulation to Root"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#8696a0',
                    cursor: 'pointer',
                    padding: '4px'
                  }}
                >
                  <RotateCcw size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setSimulatorOpen(false)}
                  title="Close Simulator"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#8696a0',
                    cursor: 'pointer',
                    padding: '4px'
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* WhatsApp Chat Area */}
            <div className="flow-simulator-chat-area">
              <div style={{ textAlign: 'center', margin: '4px 0 10px 0' }}>
                <span
                  style={{
                    background: '#182229',
                    color: '#8696a0',
                    fontSize: '10.5px',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
                  }}
                >
                  TODAY • 24-HOUR INTERACTIVE SESSION
                </span>
              </div>

              {simMessages.map((msg) => (
                <div key={msg.id} className={`flow-sim-bubble ${msg.sender}`}>
                  {/* Media / Text Header */}
                  {msg.headerType && msg.headerType !== 'NONE' && (
                    <div className="flow-sim-bubble-header">
                      {msg.headerType === 'TEXT' && (msg.headerText || 'HEADER')}
                      {msg.headerType === 'IMAGE' && (
                        <div>
                          {msg.headerMediaUrl && (
                            <img
                              src={msg.headerMediaUrl}
                              alt="Header"
                              style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '6px', marginBottom: '4px' }}
                            />
                          )}
                          <span style={{ fontSize: '10.5px', color: '#00a884' }}>📷 Image Header</span>
                        </div>
                      )}
                      {msg.headerType === 'DOCUMENT' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px', background: 'rgba(255,255,255,0.06)', borderRadius: '6px' }}>
                          <span>📄</span>
                          <span style={{ fontSize: '11px', color: '#53bdeb' }}>PDF Document Attached</span>
                        </div>
                      )}
                      {msg.headerType === 'VIDEO' && (
                        <div style={{ fontSize: '11px', color: '#53bdeb' }}>🎬 Video Attached</div>
                      )}
                    </div>
                  )}

                  {/* Body Text */}
                  <div className="flow-sim-bubble-body">{msg.bodyText}</div>

                  {/* Footer Text */}
                  {msg.footerText && <div className="flow-sim-bubble-footer">{msg.footerText}</div>}

                  {/* Timestamp */}
                  <div className="flow-sim-bubble-time">{msg.time}</div>

                  {/* Interactive Buttons */}
                  {msg.buttons && msg.buttons.length > 0 && (
                    <div className="flow-sim-buttons-container">
                      {msg.buttons.map((btn, bIdx) => (
                        <button
                          key={bIdx}
                          type="button"
                          className="flow-sim-button"
                          onClick={() => handleSimButtonClick(btn)}
                        >
                          {btn.actionType === 'URL' || btn.buttonType === 'URL' ? (
                            <Globe size={13} />
                          ) : btn.actionType === 'CALL' || btn.buttonType === 'PHONE_NUMBER' ? (
                            <Phone size={13} />
                          ) : (
                            <span>🔘</span>
                          )}
                          <span>{btn.text}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Simulated WhatsApp User Input Bar */}
            <form className="flow-simulator-input-bar" onSubmit={handleSimSendInput}>
              <input
                type="text"
                className="flow-simulator-input"
                placeholder="Type manual text to test Fallback Template..."
                value={simInputText}
                onChange={(e) => setSimInputText(e.target.value)}
              />
              <button type="submit" className="flow-simulator-send-btn" title="Send message">
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Developer API & Live Bot Integration Modal */}
      <ApiIntegrationModal
        isOpen={apiCodeOpen}
        onClose={() => setApiCodeOpen(false)}
        application={applications.find((a) => a.appId === selectedAppId) || null}
        flow={
          initialFlow ||
          ({
            _id: 'draft',
            tenantId: '',
            flowId: 'draft_preview',
            name: flowName || 'Draft Bot Flow',
            applicationId: selectedAppId || '',
            metaTemplateName: selectedTemplateName || '',
            metaTemplateCategory: currentTemplate?.category || 'MARKETING',
            category: (currentTemplate?.category as any) || 'MARKETING',
            buttons: buttonsState,
            fallbackTemplate,
            fallbackMessage,
            status: 'ACTIVE',
            isDraft: false,
            isActive: true,
            isDeleted: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          } as BotFlow)
        }
        rootTemplate={currentTemplate}
        approvedTemplates={approvedTemplates}
      />
    </div>
  );
};
