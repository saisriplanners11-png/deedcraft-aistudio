import { accountStore, session } from '../../account';
import { capturePlan } from './utils/capturePlan';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { PlanDocument, ValidationIssue, HouseDetails } from './types';
import { calculateSqMtrs, validatePlanDocument, generateLegalDescription, rotateBoundariesByQuarterTurns } from './utils/dimensionUtils';
import { PropertyDetailsForm } from './components/PropertyDetailsForm';
import { PartiesForm, PARTY_TYPE_OPTIONS } from './components/PartiesForm';
import { BoundariesForm } from './components/BoundariesForm';
import { PropertySketch } from './components/PropertySketch';
import { BoxShapeControls } from './components/BoxShapeControls';
import { PlanPreview } from './components/PlanPreview';
import { SavedPlansModal, SAMPLE_TEMPLATES } from './components/SavedPlansModal';
import { ManualSketchUploadModal } from './components/ManualSketchUploadModal';
import { SketchVerificationWorkspace } from './components/SketchVerificationWorkspace';
import { StructuredGeometryPlan } from './types/sketchGeometry';
import { calculatePolygonMetrics } from './utils/geometryEngine';
import { ExtractedSketchData, applyExtractedDataToPlan, hasExtractedPartyData } from './services/sketchAiService';
import { planStorageService } from './services/planStorageService';
import { saveAs } from 'file-saver';
import {
  FileText,
  Eye,
  Save,
  RotateCcw,
  RotateCw,
  RefreshCw,
  Printer,
  Compass,
  Building2,
  Users,
  Layers,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Camera,
  Upload,
  Sparkles,
  Sliders,
  Split,
  EyeOff,
  Maximize2,
  Copy,
  ChevronDown,
  Database,
  ListOrdered,
  LayoutGrid,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Move,
  ChevronRight,
  Check,
  Download,
  Home,
} from 'lucide-react';

const INITIAL_BLANK_PLAN: PlanDocument = {
  id: 'new-plan',
  title: 'Untitled Registration Plan',
  createdAt: new Date().toISOString().split('T')[0],
  updatedAt: new Date().toISOString().split('T')[0],
  property: {
    propertyType: 'Open Place',
    areaSqYards: '',
    areaSqMtrs: '',
    surveyNo: '',
    plotNo: '',
    houseNo: '',
    locationTemplateType: 'near_hno',
    nearHNo: '',
    locality: '',
    village: '',
    mandal: '',
    district: '',
  },
  executant: [{
    name: '',
    relation: 'S/o',
    relativeName: '',
    age: '',
    occupation: '',
    address: '',
  }],
  claimant: [{
    name: '',
    relation: 'S/o',
    relativeName: '',
    age: '',
    occupation: '',
    address: '',
  }],
  boundaries: {
    northBoundary: '',
    northDim: { raw: '', normalized: 0, unit: 'Feet' },
    southBoundary: '',
    southDim: { raw: '', normalized: 0, unit: 'Feet' },
    eastBoundary: '',
    eastDim: { raw: '', normalized: 0, unit: 'Feet' },
    westBoundary: '',
    westDim: { raw: '', normalized: 0, unit: 'Feet' },
    roadWidth: '',
    roadSides: [],
    cornerProperty: false,
    dimensionUnit: 'Feet',
  },
  witnesses: {
    witness1: '',
    witness2: '',
  },
};

const workingPlan = accountStore<PlanDocument>('guided-work');

export default function App() {
  const [workspaceTheme, setWorkspaceTheme] = useState<'light' | 'dark'>('light');

  // App Mode: 'deed-plan' for Deed Document Preparation
  const [appMode, setAppMode] = useState<'sketch-digitizer' | 'deed-plan'>('deed-plan');

  // Start with standard template loaded so user sees functional sketch immediately
  const [doc, setDoc] = useState<PlanDocument>(INITIAL_BLANK_PLAN);
  const bridgeRevision = useRef(0);
  const [viewMode, setViewMode] = useState<'editor' | 'preview'>('editor');
  const [bridgeContext] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    return { draftId: query.get('draftId'), scheduleId: query.get('scheduleId'), sessionId: query.get('sessionId') };
  });
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [workspaceSaveStatus, setWorkspaceSaveStatus] = useState('');
  const planWrites = useRef(Promise.resolve());
  const loadedPlan = useRef<PlanDocument>(INITIAL_BLANK_PLAN);
  useEffect(() => {
    if (bridgeContext.sessionId) return;
    let mounted = true;
    workingPlan.list().then(async ([saved]) => {
      const restored = saved ? await workingPlan.open('current', saved) : INITIAL_BLANK_PLAN;
      if (!mounted) return;
      setDoc(current => {
        if (current !== INITIAL_BLANK_PLAN) return current;
        loadedPlan.current = restored;
        return restored;
      });
      setWorkspaceLoaded(true);
    }).catch(() => { if (mounted) setWorkspaceSaveStatus('Could not load your plan. Reload to retry.'); });
    return () => { mounted = false; };
  }, [bridgeContext.sessionId]);
  useEffect(() => {
    if (!workspaceLoaded || doc === loadedPlan.current) return;
    const owner = session?.user.id;
    setWorkspaceSaveStatus('Saving…');
    const timer = window.setTimeout(() => {
      const task = planWrites.current.catch(() => {}).then(() => workingPlan.save('current', doc, owner));
      planWrites.current = task;
      task.then(() => setWorkspaceSaveStatus('Saved')).catch(error => setWorkspaceSaveStatus('Save failed. ' + (error.message || 'Edit again to retry.')));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [doc, workspaceLoaded]);
  const [bridgeSeeded, setBridgeSeeded] = useState(!bridgeContext.sessionId);
  const [pendingUse, setPendingUse] = useState(false);
  const bridgePost = (type: string, payload: object = {}) => window.parent.postMessage({ type, ...bridgeContext, revision: bridgeRevision.current, ...payload }, window.location.origin);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const data = event.data;
      if (event.origin !== window.location.origin || event.source !== window.parent
        || data?.draftId !== bridgeContext.draftId || data?.scheduleId !== bridgeContext.scheduleId || data?.sessionId !== bridgeContext.sessionId) return;
      if (data.type === 'deedcraft:guided-plan-handshake') bridgePost('deedcraft:guided-plan-ready');
      if (data.type === 'deedcraft:guided-plan-theme' && (data.theme === 'light' || data.theme === 'dark')) setWorkspaceTheme(data.theme);
      if (data.type === 'deedcraft:guided-plan-seed' && data.doc?.property && data.doc?.boundaries && Array.isArray(data.doc.executant) && Array.isArray(data.doc.claimant)) {
        if (!data.seed || data.revision <= bridgeRevision.current) return;
        bridgeRevision.current = data.revision;
        setPendingUse(false);
        setDoc(data.doc); setBridgeSeeded(true);
      }
      if (data.type === 'deedcraft:guided-plan-request-use' && data.revision === bridgeRevision.current) { setAppMode('deed-plan'); setViewMode('preview'); setPendingUse(true); }
    };
    window.addEventListener('message', receive);
    bridgePost('deedcraft:guided-plan-ready');
    return () => window.removeEventListener('message', receive);
  }, [bridgeContext]);
  useEffect(() => {
    if (bridgeSeeded && bridgeContext.sessionId) bridgePost('deedcraft:guided-plan-change', { doc });
  }, [doc, bridgeSeeded]);
  useEffect(() => {
    if (!pendingUse || viewMode !== 'preview' || !bridgeSeeded) return;
    let cancelled = false;
    (async () => {
      try {
        const errors = validatePlanDocument(doc).filter(issue => issue.severity === 'error');
        if (errors.length) throw new Error(`Review the plan before selecting it: ${errors.map(issue => issue.message).join(' ')}`);
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        const element = document.getElementById('printable-plan-document');
        if (!element) throw new Error('Open the full plan preview and try again.');
        const canvas = await capturePlan(element);
        if (!cancelled) bridgePost('deedcraft:guided-plan-use', { doc, png: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height });
      } catch (error: any) {
        if (!cancelled) bridgePost('deedcraft:guided-plan-error', { error: error.message || 'Could not prepare this plan.' });
      } finally { if (!cancelled) setPendingUse(false); }
    })();
    return () => { cancelled = true; };
  }, [pendingUse, viewMode, bridgeSeeded, doc]);
  const [sectionFlowMode, setSectionFlowMode] = useState<'step-by-step' | 'all'>('step-by-step');
  const [activeTab, setActiveTab] = useState<'all' | 'property' | 'parties' | 'boundaries'>('property');
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [libraryInitialTab, setLibraryInitialTab] = useState<'saved' | 'templates'>('saved');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Manual Hand-Drawn Sketch Upload & Tracing State
  const [isManualUploadOpen, setIsManualUploadOpen] = useState(false);
  const manualSketchImage = doc.sketchImage || null;
  const setManualSketchImage = (image: string) => setDoc(current => ({ ...current, sketchImage: image }));
  const [manualSketchMeta, setManualSketchMeta] = useState<ExtractedSketchData | null>(null);
  const [sketchViewMode, setSketchViewMode] = useState<'cad' | 'overlay' | 'side-by-side'>('cad');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.45);
  const [syncNorthWithMap, setSyncNorthWithMap] = useState<boolean>(false);
  const [useSaleDeedFormat, setUseSaleDeedFormat] = useState<boolean>(false);
  const [autoAlignBoundariesWithMap, setAutoAlignBoundariesWithMap] = useState<boolean>(true);
  const [copiedLegalText, setCopiedLegalText] = useState(false);
  const [activeEditorSketchTab, setActiveEditorSketchTab] = useState<
    | 'none'
    | 'sync-style'
    | 'map-rotation'
    | 'north-symbol'
    | 'move-map'
    | 'box-shape'
    | 'map-scale'
    | 'house-scale'
    | 'deed-scale'
    | 'badge-scale'
    | 'all'
  >('map-rotation');

  // Apply digitized structured geometry to registration deed document
  const handleApplyDigitizedGeometryToDeed = (geoPlan: StructuredGeometryPlan) => {
    let nDim = "40'-0\"";
    let sDim = "40'-0\"";
    let eDim = "60'-0\"";
    let wDim = "60'-0\"";
    let nBound = 'NEIGHBOUR PROPERTY';
    let sBound = 'ROAD';
    let eBound = 'NEIGHBOUR PROPERTY';
    let wBound = 'NEIGHBOUR PROPERTY';

    geoPlan.property.segments.forEach((seg) => {
      if (seg.direction === 'N' || seg.direction === 'NW' || seg.direction === 'NE') {
        nDim = seg.dimensionText || nDim;
        nBound = seg.boundaryName || nBound;
      } else if (seg.direction === 'S' || seg.direction === 'SE' || seg.direction === 'SW') {
        sDim = seg.dimensionText || sDim;
        sBound = seg.boundaryName || sBound;
      } else if (seg.direction === 'E') {
        eDim = seg.dimensionText || eDim;
        eBound = seg.boundaryName || eBound;
      } else if (seg.direction === 'W') {
        wDim = seg.dimensionText || wDim;
        wBound = seg.boundaryName || wBound;
      }
    });

    const metrics = calculatePolygonMetrics(geoPlan.property.points, geoPlan.property.segments);

    const updatedPlan: PlanDocument = {
      ...doc,
      title: geoPlan.title || doc.title,
      property: {
        ...doc.property,
        areaSqYards: metrics.areaSqYds || doc.property.areaSqYards,
        areaSqMtrs: metrics.areaSqMtrs || doc.property.areaSqMtrs,
        houseNo: geoPlan.specification?.houseNo || doc.property.houseNo,
        surveyNo: geoPlan.specification?.surveyNo || doc.property.surveyNo,
        plotNo: geoPlan.specification?.plotNo || doc.property.plotNo,
      },
      boundaries: {
        ...doc.boundaries,
        northDim: { raw: nDim, normalized: parseFloat(nDim) || 40, unit: 'Feet' },
        southDim: { raw: sDim, normalized: parseFloat(sDim) || 40, unit: 'Feet' },
        eastDim: { raw: eDim, normalized: parseFloat(eDim) || 60, unit: 'Feet' },
        westDim: { raw: wDim, normalized: parseFloat(wDim) || 60, unit: 'Feet' },
        northBoundary: nBound,
        southBoundary: sBound,
        eastBoundary: eBound,
        westBoundary: wBound,
        northRotation: geoPlan.orientation.northArrowAngle || 0,
      },
    };

    setDoc(updatedPlan);
    setAppMode('deed-plan');
    showToast('డిజిటైజ్ చేసిన ప్లాన్ వివరాలు రిజిస్ట్రేషన్ డీడ్ ఫారమ్‌కు బదిలీ చేయబడ్డాయి! (Transferred to Deed Plan)');
  };

  const legalDesc = useMemo(() => generateLegalDescription(doc), [doc]);

  const handleToggleSyncNorth = (checked: boolean) => {
    setSyncNorthWithMap(checked);
    if (checked) {
      const currentMapRot = doc.boundaries.mapRotation || 0;
      setDoc({
        ...doc,
        boundaries: {
          ...doc.boundaries,
          northRotation: currentMapRot,
        },
      });
      showToast(`Sync North with Map ఆన్ చేయబడింది: నార్త్ & మ్యాప్ ${currentMapRot}° వద్ద స్టాండర్డ్‌గా సింక్ అయ్యాయి`);
    } else {
      showToast('Sync North with Map ఆఫ్ చేయబడింది');
    }
  };

  const handleMapRotation = (angleInput: number) => {
    const newAngle = ((Math.round(angleInput) % 360) + 360) % 360;

    if (syncNorthWithMap) {
      // Standard Direction: Map and North rotate in matching standard direction
      setDoc({
        ...doc,
        boundaries: {
          ...doc.boundaries,
          mapRotation: newAngle,
          northRotation: newAngle,
        },
      });
      showToast(`మ్యాప్ & నార్త్ ${newAngle}° స్టాండర్డ్ డైరెక్షన్‌లో రొటేట్ అయ్యాయి (Map & North: ${newAngle}°)`);
    } else {
      setDoc({
        ...doc,
        boundaries: {
          ...doc.boundaries,
          mapRotation: newAngle,
        },
      });
    }
  };

  const handleAlignBoundariesToCurrentRotation = () => {
    const currentMapRot = doc.boundaries.mapRotation || 0;
    const quarterTurn = Math.round(currentMapRot / 90) % 4;
    const turns = ((quarterTurn % 4) + 4) % 4;

    if (turns === 0 && currentMapRot === 0) {
      showToast('మ్యాప్ ఇప్పటికే స్టాండర్డ్ 0° ఓరియంటేషన్‌లో ఉంది (Already at standard orientation)');
      return;
    }

    const shifted = rotateBoundariesByQuarterTurns(doc.boundaries, turns === 0 ? 1 : turns);
    setDoc({
      ...doc,
      boundaries: {
        ...shifted,
        mapRotation: 0,
      },
    });
    showToast('బౌండరీలు మరియు కొలతలు రొటేషన్‌కు అనుగుణంగా అలైన్ చేయబడ్డాయి! (Boundaries & Dimensions aligned)');
  };

  const handleBoundaryFontWeightChange = (weight: 'normal' | 'bold') => {
    setDoc({
      ...doc,
      boundaries: {
        ...doc.boundaries,
        boundaryFontWeight: weight,
      },
    });
    showToast(weight === 'normal' ? 'బౌండరీలు & హౌస్ కొలతలు Bold కాకుండా సెట్ చేయబడ్డాయి (Normal Weight Set)' : 'బౌండరీలు & హౌస్ కొలతలు Bold గా సెట్ చేయబడ్డాయి (Bold Set)');
  };

  const handleNorthRotation = (angleInput: number) => {
    const newAngle = ((Math.round(angleInput) % 360) + 360) % 360;
    if (syncNorthWithMap) {
      setDoc({
        ...doc,
        boundaries: {
          ...doc.boundaries,
          northRotation: newAngle,
          mapRotation: newAngle,
        },
      });
    } else {
      setDoc({
        ...doc,
        boundaries: {
          ...doc.boundaries,
          northRotation: newAngle,
        },
      });
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleApplyManualSketch = (
    updatedPlan: PlanDocument,
    sketchImageUrl: string,
    extractedData: ExtractedSketchData
  ) => {
    setDoc(updatedPlan);
    setManualSketchImage(sketchImageUrl);
    setManualSketchMeta(extractedData);
    setSketchViewMode('side-by-side');
    showToast('చేతితో గీసిన ప్లాన్ కొలతలు వర్తింపజేయబడ్డాయి! (Drawing Applied Same to Same)');
  };

  // Real-time validation
  const validationIssues: ValidationIssue[] = useMemo(() => {
    return validatePlanDocument(doc);
  }, [doc]);

  const errors = validationIssues.filter((i) => i.severity === 'error');
  const warnings = validationIssues.filter((i) => i.severity === 'warning');
  const [isSaveMenuOpen, setIsSaveMenuOpen] = useState(false);
  const [savedPlansCount, setSavedPlansCount] = useState<number>(() => {
    return planStorageService.getPlansSynchronous().length;
  });
  const saveMenuRef = useRef<HTMLDivElement>(null);

  // Sync count on mount and when library is closed
  const refreshSavedCount = async () => {
    const plans = await planStorageService.getAllPlans();
    setSavedPlansCount(plans.length);
  };

  useEffect(() => {
    refreshSavedCount();
  }, [isLibraryOpen]);

  // Keyboard shortcut: Ctrl+S or Cmd+S to save instantly
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSavePlan();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doc]);

  // Close Save Menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (saveMenuRef.current && !saveMenuRef.current.contains(e.target as Node)) {
        setIsSaveMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Action: New Plan
  const handleNewPlan = () => {
    if (window.confirm('Start a new registration plan? Unsaved changes will be cleared.')) {
      setDoc({
        ...INITIAL_BLANK_PLAN,
        id: `plan-${Date.now()}`,
        createdAt: new Date().toISOString().split('T')[0],
        updatedAt: new Date().toISOString().split('T')[0],
      });
      setViewMode('editor');
      showToast('Initialized new registration plan.');
    }
  };

  // Action: Save Plan (Unlimited Storage via IndexedDB)
  const handleSavePlan = async (options?: { asNewCopy?: boolean; customTitle?: string }) => {
    try {
      setIsSaveMenuOpen(false);
      const result = await planStorageService.savePlan(doc, options);
      setDoc(result.savedPlan);
      setSavedPlansCount(result.totalCount);
      setLibraryInitialTab('saved');

      if (options?.asNewCopy) {
        showToast(`✅ కొత్త కాపీగా సేవ్ అయ్యింది (Saved as New Copy! Total: ${result.totalCount})`);
      } else {
        showToast(`✅ ప్లాన్ 'My Saved Plans' లో సేవ్ అయ్యింది (Saved! Total: ${result.totalCount})`);
      }
    } catch (e) {
      console.error(e);
      showToast('Error saving plan to storage.');
    }
  };

  // Action: Calculate Area
  const handleCalculateArea = () => {
    if (doc.property.areaSqYards !== '') {
      const calculated = calculateSqMtrs(doc.property.areaSqYards);
      setDoc((prev) => ({
        ...prev,
        property: {
          ...prev.property,
          areaSqMtrs: calculated,
        },
      }));
      showToast(`Area calculated: ${calculated} Sq.Metres`);
    } else {
      showToast('Please enter Total Area in Sq.Yards first.');
    }
  };

  // Action: Generate Sketch (re-syncs and scrolls to sketch)
  const handleGenerateSketch = () => {
    showToast('Sketch dimensions & boundaries updated.');
    const sketchElement = document.getElementById('live-sketch-panel');
    if (sketchElement) {
      sketchElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (!bridgeSeeded) return <p role="status">Loading the schedule from your deed draft…</p>;

  return (
    <div data-theme={workspaceTheme} className="guided-plan-workspace min-h-screen bg-[#F4F5F7] text-slate-900 flex flex-col font-sans">
      {workspaceSaveStatus && <p role="status">{workspaceSaveStatus}</p>}
      {/* Top Application Bar */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/90 sticky top-0 z-40 shadow-[0_1px_2px_rgba(15,23,42,0.03)] print:hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.12)]">
              <Compass className="w-5 h-5 text-rose-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
                PROPERTY REGISTRATION PLAN & SKETCH
              </h1>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Cadastral Survey Sketch & Registration Deed Drafting Studio
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
            <button
              type="button"
              id="btn-app-upload-sketch-top"
              onClick={() => setIsManualUploadOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-rose-800 bg-rose-50/90 hover:bg-rose-100 rounded-lg border border-rose-200/90 cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0"
              title="చేతితో గీసిన స్కెచ్ ఫోటో లేదా PDF అప్‌లోడ్ చేసి ఆటోమేటిక్ డ్రాయింగ్ పొందండి"
            >
              <Camera className="w-3.5 h-3.5 text-rose-700 shrink-0" />
              <span>Upload Sketch</span>
            </button>

            <label
              htmlFor="app-header-open-plan-file"
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200/90 cursor-pointer transition-colors duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] whitespace-nowrap shrink-0"
              title="గతంలో డౌన్‌లోడ్ చేసుకున్న ఎడిటబుల్ ప్లాన్ ఫైల్ (.plan.json) ను ఓపెన్ చేసి ఎడిట్ చేయండి"
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Open Plan</span>
              <input
                type="file"
                id="app-header-open-plan-file"
                accept=".json,.plan.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    try {
                      const parsed = JSON.parse(event.target?.result as string);
                      const loaded = Array.isArray(parsed) ? parsed[0] : parsed;
                      if (loaded && (loaded.property || loaded.boundaries)) {
                        setDoc(loaded);
                        showToast('✅ ఎడిటబుల్ ప్లాన్ విజయవంతంగా ఓపెన్ అయ్యింది! (Editable Plan Loaded)');
                      } else {
                        showToast('⚠️ సరైన ప్లాన్ ఫైల్ కాదు (Invalid plan data format)');
                      }
                    } catch {
                      showToast('⚠️ JSON ఫైల్ చదవడంలో లోపం తలెత్తింది (Failed to parse JSON file)');
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              id="btn-app-library"
              onClick={() => {
                setLibraryInitialTab('saved');
                setIsLibraryOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200/90 cursor-pointer transition-colors duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] whitespace-nowrap shrink-0 tabular-nums"
              title="View all saved plans and templates"
            >
              <Database className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Saved ({savedPlansCount})</span>
            </button>

            <button
              type="button"
              id="btn-app-new"
              onClick={handleNewPlan}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200/90 cursor-pointer transition-colors duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>New Plan</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toastMessage}
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 w-full mx-auto p-4 sm:p-6 lg:p-8 print:p-0 print:m-0 print:max-w-none print:w-full ${viewMode === 'preview' ? 'max-w-[1440px]' : 'max-w-7xl'}`}>

        {appMode === 'sketch-digitizer' ? (
          /* ================= SKETCH DIGITIZER & ACCURATE RECONSTRUCTION WORKSPACE ================= */
          <SketchVerificationWorkspace
            uploadedImageUrl={manualSketchImage}
            onApplyPlanToApp={handleApplyDigitizedGeometryToDeed}
          />
        ) : viewMode === 'preview' ? (
          /* ================= PREVIEW MODE ================= */
          <PlanPreview
            document={doc}
            validationIssues={validationIssues}
            onEdit={() => setViewMode('editor')}
            onSave={handleSavePlan}
            onNewPlan={handleNewPlan}
            onUpdateBoundaries={(newBoundaries) => setDoc({ ...doc, boundaries: newBoundaries })}
            onUpdateProperty={(newProperty) => setDoc({ ...doc, property: newProperty })}
          />
        ) : (
          /* ================= EDITOR MODE ================= */
          <div className="space-y-6">
            {/* View Mode Option Selector & Navigation */}
            <div className="bg-white p-3 sm:px-4 sm:py-3 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider hidden sm:inline">
                  ఫామ్ ఆప్షన్ (View Option):
                </span>
                <div className="inline-flex p-1 bg-slate-100/90 rounded-lg border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => {
                      setSectionFlowMode('step-by-step');
                      if (activeTab === 'all') setActiveTab('property');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 cursor-pointer ${
                      sectionFlowMode === 'step-by-step'
                        ? 'bg-slate-900 text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>స్టెప్-బై-స్టెప్ (Step-by-Step)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSectionFlowMode('all');
                      setActiveTab('all');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors duration-150 cursor-pointer ${
                      sectionFlowMode === 'all'
                        ? 'bg-slate-900 text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>అన్ని సెక్షన్లు ఒకేసారి (All Sections)</span>
                  </button>
                </div>
              </div>

              {/* Status Indicator */}
              <div className="flex items-center gap-2">
                {errors.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-rose-50 text-rose-800 rounded-md border border-rose-200/90 tabular-nums">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-700" />
                    {errors.length} Required Field{errors.length > 1 ? 's' : ''} Missing
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 rounded-md border border-emerald-200/90">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    Plan Validated
                  </span>
                )}
              </div>
            </div>

            {/* Stepper Navigation bar when in Step-by-Step Mode */}
            {sectionFlowMode === 'step-by-step' && (
              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">
                      Step {activeTab === 'parties' ? 2 : activeTab === 'boundaries' ? 3 : 1} of 3
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-xs font-semibold text-slate-800">
                      {activeTab === 'property' && 'ఆస్తి వివరాలు & విస్తీర్ణం (Property Details)'}
                      {activeTab === 'parties' && 'విక్రేత & కొనుగోలుదారు వివరాలు (Executant & Claimant)'}
                      {activeTab === 'boundaries' && 'సరిహద్దులు, రోడ్లు & CAD స్కెచ్ (Boundaries & Sketch)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium">పురోగతి:</span>
                    <div className="w-24 sm:w-36 bg-slate-100 h-1.5 rounded-full overflow-hidden border border-slate-200/80">
                      <div
                        className="bg-rose-700 h-full transition-all duration-300 rounded-full"
                        style={{
                          width: activeTab === 'property' ? '33%' : activeTab === 'parties' ? '66%' : '100%',
                        }}
                      />
                    </div>
                    <span className="font-semibold text-slate-800 font-mono tabular-nums">
                      {activeTab === 'property' ? '33%' : activeTab === 'parties' ? '66%' : '100%'}
                    </span>
                  </div>
                </div>

                {/* 3 Step Navigation Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('property')}
                    className={`p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer flex items-center justify-between ${
                      activeTab === 'property'
                        ? 'bg-rose-50/50 border-rose-700/50 ring-1 ring-rose-700/15'
                        : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold tabular-nums ${
                        activeTab === 'property' ? 'bg-rose-700 text-white' : 'bg-slate-200/90 text-slate-700'
                      }`}>
                        1
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Property Details</div>
                        <div className="text-[10.5px] text-slate-500">ఆస్తి వివరాలు & సర్వే నెం</div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${activeTab === 'property' ? 'text-rose-700' : 'text-slate-400'}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('parties')}
                    className={`p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer flex items-center justify-between ${
                      activeTab === 'parties'
                        ? 'bg-rose-50/50 border-rose-700/50 ring-1 ring-rose-700/15'
                        : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold tabular-nums ${
                        activeTab === 'parties' ? 'bg-rose-700 text-white' : 'bg-slate-200/90 text-slate-700'
                      }`}>
                        2
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Parties (పార్టీలు)</div>
                        <div className="text-[10.5px] text-slate-500">విక్రేత & కొనుగోలుదారు</div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${activeTab === 'parties' ? 'text-rose-700' : 'text-slate-400'}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('boundaries')}
                    className={`p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer flex items-center justify-between ${
                      activeTab === 'boundaries'
                        ? 'bg-rose-50/50 border-rose-700/50 ring-1 ring-rose-700/15'
                        : 'bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold tabular-nums ${
                        activeTab === 'boundaries' ? 'bg-rose-700 text-white' : 'bg-slate-200/90 text-slate-700'
                      }`}>
                        3
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Boundaries & Sketch</div>
                        <div className="text-[10.5px] text-slate-500">సరిహద్దులు & కొలతలు</div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${activeTab === 'boundaries' ? 'text-rose-700' : 'text-slate-400'}`} />
                  </button>
                </div>
              </div>
            )}

            {/* Layout: Form Panels (Left) + Live Sketch & Quick Legal Text (Right) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Column: Input Forms */}
              <div className="xl:col-span-7 space-y-6">
                {sectionFlowMode === 'step-by-step' ? (
                  /* Step-by-Step Form View */
                  <>
                    {activeTab === 'property' && (
                      <PropertyDetailsForm

                        property={doc.property}
                        boundaries={doc.boundaries}
                        onChange={(updated) => setDoc({ ...doc, property: updated })}
                        onCalculateArea={handleCalculateArea}
                        onApplyExtractedData={(extracted) => {
                          const updatedPlan = applyExtractedDataToPlan(doc, extracted);
                          setDoc(updatedPlan);
                          const housePart = updatedPlan.property.houseNo ? ` | H.No: ${updatedPlan.property.houseNo}` : '';
                          const plotPart = updatedPlan.property.plotNo ? ` | Plot: ${updatedPlan.property.plotNo}` : '';
                          const syPart = updatedPlan.property.surveyNo ? ` | Sy: ${updatedPlan.property.surveyNo}` : '';
                          const execList = updatedPlan.executant.filter((e) => hasExtractedPartyData(e));
                          const claimList = updatedPlan.claimant.filter((c) => hasExtractedPartyData(c));
                          const execCount = execList.length;
                          const claimCount = claimList.length;
                          const execTypes = Array.from(new Set(execList.map((e) => PARTY_TYPE_OPTIONS.find((o) => o.value === e.partyType)?.label || e.partyType || 'Individual'))).join(', ');
                          const partiesPart = execCount > 0 || claimCount > 0 ? ` | ${execCount} Executant(s)${execTypes ? ` [${execTypes}]` : ''}, ${claimCount} Claimant(s)` : '';
                          showToast(`డాక్యుమెంట్ నుండి వివరాలు విజయవంతంగా ఆటో-ఫిల్ అయ్యాయి!${housePart}${plotPart}${syPart}${partiesPart}`);
                        }}
                      />
                    )}

                    {activeTab === 'parties' && (
                      <PartiesForm
                        executant={doc.executant}
                        claimant={doc.claimant}
                        witnesses={doc.witnesses}
                        onExecutantChange={(updated) => setDoc({ ...doc, executant: updated })}
                        onClaimantChange={(updated) => setDoc({ ...doc, claimant: updated })}
                        onWitnessesChange={(updated) => setDoc({ ...doc, witnesses: updated })}
                        onApplyExtractedData={(extracted) => {
                          const updatedPlan = applyExtractedDataToPlan(doc, extracted);
                          setDoc(updatedPlan);
                          const execList = updatedPlan.executant.filter((e) => hasExtractedPartyData(e));
                          const claimList = updatedPlan.claimant.filter((c) => hasExtractedPartyData(c));
                          const execTypes = Array.from(new Set(execList.map((e) => PARTY_TYPE_OPTIONS.find((o) => o.value === e.partyType)?.label || e.partyType || 'Individual'))).join(', ');
                          showToast(`డాక్యుమెంట్ నుండి ${execList.length} Executants${execTypes ? ` (${execTypes})` : ''} & ${claimList.length} Claimants ఆటో-ఫిల్ అయ్యాయి!`);
                        }}
                      />
                    )}

                    {activeTab === 'boundaries' && (
                      <BoundariesForm
                        boundaries={doc.boundaries}
                        onChange={(updated) => setDoc({ ...doc, boundaries: updated })}
                        onGenerateSketch={handleGenerateSketch}
                      />
                    )}

                    {/* Step Navigation Controls (Previous / Next / Finish) */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={activeTab === 'property'}
                        onClick={() => {
                          if (activeTab === 'parties') setActiveTab('property');
                          if (activeTab === 'boundaries') setActiveTab('parties');
                        }}
                        className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                          activeTab === 'property'
                            ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border border-slate-200'
                            : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 cursor-pointer'
                        }`}
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>వెనుకకు (Previous Step)</span>
                      </button>

                      <div className="flex items-center gap-2">
                        {activeTab === 'property' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('parties')}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shadow-[0_1px_2px_rgba(15,23,42,0.1)] cursor-pointer transition-colors duration-150"
                          >
                            <span>తదుపరి: 2. పార్టీల వివరాలు (Next: Parties)</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}

                        {activeTab === 'parties' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('boundaries')}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white shadow-[0_1px_2px_rgba(15,23,42,0.1)] cursor-pointer transition-colors duration-150"
                          >
                            <span>తదుపరి: 3. సరిహద్దులు & స్కెచ్ (Next: Boundaries)</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}

                        {activeTab === 'boundaries' && (
                          <button
                            type="button"
                            onClick={() => setViewMode('preview')}
                            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)] cursor-pointer transition-colors duration-150"
                          >
                            <Eye className="w-4 h-4 text-rose-400" />
                            <span>పూర్తి రిజిస్ట్రేషన్ ప్లాన్ ప్రివ్యూ చూడండి (Finish & View Plan)</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  /* All Sections View with Section Header Dividers */
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-white text-slate-900 rounded-xl border border-slate-200/90 border-l-4 border-l-slate-900 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="flex items-center gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-rose-700 text-white flex items-center justify-center text-[10px] font-bold tabular-nums">
                            1
                          </span>
                          <span>దశ 1: ఆస్తి వివరాలు & కొలతలు (Property Details)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSectionFlowMode('step-by-step');
                            setActiveTab('property');
                          }}
                          className="text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer"
                        >
                          ఈ దశ మాత్రమే చూడండి (Focus Step 1)
                        </button>
                      </div>
                      <PropertyDetailsForm

                        property={doc.property}
                        boundaries={doc.boundaries}
                        onChange={(updated) => setDoc({ ...doc, property: updated })}
                        onCalculateArea={handleCalculateArea}
                        onApplyExtractedData={(extracted) => {
                          const updatedPlan = applyExtractedDataToPlan(doc, extracted);
                          setDoc(updatedPlan);
                          const housePart = updatedPlan.property.houseNo ? ` | H.No: ${updatedPlan.property.houseNo}` : '';
                          const plotPart = updatedPlan.property.plotNo ? ` | Plot: ${updatedPlan.property.plotNo}` : '';
                          const syPart = updatedPlan.property.surveyNo ? ` | Sy: ${updatedPlan.property.surveyNo}` : '';
                          const execList = updatedPlan.executant.filter((e) => hasExtractedPartyData(e));
                          const claimList = updatedPlan.claimant.filter((c) => hasExtractedPartyData(c));
                          const execCount = execList.length;
                          const claimCount = claimList.length;
                          const execTypes = Array.from(new Set(execList.map((e) => PARTY_TYPE_OPTIONS.find((o) => o.value === e.partyType)?.label || e.partyType || 'Individual'))).join(', ');
                          const partiesPart = execCount > 0 || claimCount > 0 ? ` | ${execCount} Executant(s)${execTypes ? ` [${execTypes}]` : ''}, ${claimCount} Claimant(s)` : '';
                          showToast(`డాక్యుమెంట్ నుండి వివరాలు విజయవంతంగా ఆటో-ఫిల్ అయ్యాయి!${housePart}${plotPart}${syPart}${partiesPart}`);
                        }}
                      />
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-white text-slate-900 rounded-xl border border-slate-200/90 border-l-4 border-l-slate-900 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="flex items-center gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-rose-700 text-white flex items-center justify-center text-[10px] font-bold tabular-nums">
                            2
                          </span>
                          <span>దశ 2: విక్రేత & కొనుగోలుదారు వివరాలు (Executant / Claimant)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSectionFlowMode('step-by-step');
                            setActiveTab('parties');
                          }}
                          className="text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer"
                        >
                          ఈ దశ మాత్రమే చూడండి (Focus Step 2)
                        </button>
                      </div>
                      <PartiesForm
                        executant={doc.executant}
                        claimant={doc.claimant}
                        witnesses={doc.witnesses}
                        onExecutantChange={(updated) => setDoc({ ...doc, executant: updated })}
                        onClaimantChange={(updated) => setDoc({ ...doc, claimant: updated })}
                        onWitnessesChange={(updated) => setDoc({ ...doc, witnesses: updated })}
                        onApplyExtractedData={(extracted) => {
                          const updatedPlan = applyExtractedDataToPlan(doc, extracted);
                          setDoc(updatedPlan);
                          const execList = updatedPlan.executant.filter((e) => hasExtractedPartyData(e));
                          const claimList = updatedPlan.claimant.filter((c) => hasExtractedPartyData(c));
                          const execTypes = Array.from(new Set(execList.map((e) => PARTY_TYPE_OPTIONS.find((o) => o.value === e.partyType)?.label || e.partyType || 'Individual'))).join(', ');
                          showToast(`డాక్యుమెంట్ నుండి ${execList.length} Executants${execTypes ? ` (${execTypes})` : ''} & ${claimList.length} Claimants ఆటో-ఫిల్ అయ్యాయి!`);
                        }}
                      />
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-white text-slate-900 rounded-xl border border-slate-200/90 border-l-4 border-l-slate-900 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="flex items-center gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-rose-700 text-white flex items-center justify-center text-[10px] font-bold tabular-nums">
                            3
                          </span>
                          <span>దశ 3: సరిహద్దులు, రోడ్లు & ఆటో CAD స్కెచ్ (Boundaries & Dimensions)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSectionFlowMode('step-by-step');
                            setActiveTab('boundaries');
                          }}
                          className="text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer"
                        >
                          ఈ దశ మాత్రమే చూడండి (Focus Step 3)
                        </button>
                      </div>
                      <BoundariesForm
                        boundaries={doc.boundaries}
                        onChange={(updated) => setDoc({ ...doc, boundaries: updated })}
                        onGenerateSketch={handleGenerateSketch}
                      />
                    </div>

                    {/* Bottom Button to View Final Plan Preview & Quick Editable Download */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          id="btn-quick-download-plan-json"
                          onClick={() => {
                            const safeSurvey = (doc.property.surveyNo || doc.property.plotNo || 'Doc').replace(/[^a-zA-Z0-9_-]/g, '_');
                            const safeVillage = (doc.property.village || 'Registration').replace(/[^a-zA-Z0-9_-]/g, '_');
                            const fileName = `Plan_SyNo_${safeSurvey}_${safeVillage}_Editable.plan.json`;
                            const jsonStr = JSON.stringify(doc, null, 2);
                            const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
                            saveAs(blob, fileName);
                            showToast('✅ ఎడిటబుల్ ప్లాన్ ఫైల్ (.plan.json) డౌన్‌లోడ్ అయ్యింది!');
                          }}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 cursor-pointer transition-colors duration-150"
                          title="ఈ ప్లాన్‌ను ఎడిటబుల్ ఫైల్ (.plan.json) గా డౌన్‌లోడ్ చేయండి"
                        >
                          <Download className="w-4 h-4 text-slate-500" />
                          <span>Download Editable Plan (.json)</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className="inline-flex items-center gap-2 h-9 px-5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)] cursor-pointer transition-colors duration-150"
                      >
                        <Eye className="w-4 h-4 text-rose-400" />
                        <span>పూర్తి ప్లాన్ ప్రివ్యూ & వర్డ్ / CAD డౌన్‌లోడ్ (Proceed to Plan Preview) →</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Right Column: Live Property Sketch & Summary */}
              <div className="xl:col-span-5 space-y-6 xl:sticky xl:top-20">
                {/* Live Sketch Card */}
                <div
                  id="live-sketch-panel"
                  className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-slate-100 text-slate-800 rounded-lg border border-slate-200/70">
                        <Layers className="w-4 h-4 text-rose-700" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 tracking-tight">Automatic Property Sketch</h3>
                        <p className="text-[11px] text-slate-500">
                          Cadastral Vector · Proportional 4-edge plot with exact dimensions & North arrow
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        id="btn-upload-manual-sketch-card"
                        onClick={() => setIsManualUploadOpen(true)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors duration-150"
                        title="చేతితో గీసిన స్కెచ్ ఫోటో లేదా PDF అప్‌లోడ్ చేయండి"
                      >
                        <Camera className="w-3.5 h-3.5 text-rose-100" />
                        <span>Upload Handwritten Sketch</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className="text-xs font-semibold text-slate-700 hover:text-rose-700 hover:underline cursor-pointer"
                      >
                        Full Plan →
                      </button>
                    </div>
                  </div>

                  {/* If Handwritten Sketch is Uploaded: Show Compare & Tracing Bar */}
                  {manualSketchImage && (
                    <div className="p-2.5 bg-rose-50/60 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-slate-800">
                          చేతి రాత స్కెచ్ లోడ్ చేయబడింది (Handwritten Sketch Loaded)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSketchViewMode('cad')}
                          className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                            sketchViewMode === 'cad'
                              ? 'bg-rose-700 text-white shadow-2xs'
                              : 'bg-white text-slate-700 hover:bg-rose-100'
                          }`}
                        >
                          CAD Drawing
                        </button>
                        <button
                          type="button"
                          onClick={() => setSketchViewMode('side-by-side')}
                          className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            sketchViewMode === 'side-by-side'
                              ? 'bg-rose-700 text-white shadow-2xs'
                              : 'bg-white text-slate-700 hover:bg-rose-100'
                          }`}
                        >
                          <Split className="w-3 h-3" />
                          Side-by-Side (పోల్చి చూడండి)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSketchViewMode('overlay')}
                          className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                            sketchViewMode === 'overlay'
                              ? 'bg-rose-700 text-white shadow-2xs'
                              : 'bg-white text-slate-700 hover:bg-rose-100'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          Overlay (ట్రేసింగ్)
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsManualUploadOpen(true)}
                          className="px-2 py-1 text-[11px] font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-md transition-all cursor-pointer"
                        >
                          Change / Re-scan
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SVG Sketch Display */}
                  <div className="w-full">
                    {/* Map Controls: Selectable Option Tabs */}
                    <div className="mb-3 bg-[#F8FAFC] p-3 rounded-xl border border-slate-200/90 space-y-2.5">
                      {/* Header & Show All Toggle */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80">
                        <span className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-rose-700" />
                          Sketch Options (సెలెక్ట్ చేసిన ఆప్షన్ మాత్రమే కనిపిస్తుంది):
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveEditorSketchTab((prev) => (prev === 'all' ? 'none' : 'all'))}
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded border cursor-pointer transition-colors duration-150 ${
                            activeEditorSketchTab === 'all'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {activeEditorSketchTab === 'all' ? 'Collapse All' : 'Show All'}
                        </button>
                      </div>

                      {/* Ordered Selectable Option Buttons */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {[
                          { id: 'sync-style', label: 'Sync & Style', badge: (doc.boundaries.boundaryFontWeight || 'normal') === 'bold' ? 'Bold' : 'Normal' },
                          { id: 'map-rotation', label: 'Map Rotation', badge: `${doc.boundaries.mapRotation || 0}°` },
                          { id: 'north-symbol', label: 'North Symbol', badge: `${doc.boundaries.northRotation || 0}°` },
                          { id: 'move-map', label: 'Move Plot Map', badge: `${doc.boundaries.mapOffsetX || 0},${doc.boundaries.mapOffsetY || 0}` },
                          { id: 'box-shape', label: 'Box Shape', badge: (doc.boundaries.boxShapeMode || 'auto').toUpperCase() },
                          { id: 'map-scale', label: 'Map Scale', badge: `${doc.boundaries.sketchScale ?? 100}%` },
                          { id: 'house-scale', label: 'House Map Scale', badge: `${doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}%` },
                          { id: 'deed-scale', label: 'Deed Text', badge: `${doc.boundaries.deedMatterScale ?? doc.boundaries.textScale ?? 100}%` },
                          { id: 'badge-scale', label: 'Plot & House Badge', badge: `${doc.boundaries.plotTextScale ?? 100}%` },
                        ].map((opt) => {
                          const isActive = activeEditorSketchTab === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setActiveEditorSketchTab((prev) => (prev === opt.id ? 'none' : (opt.id as typeof activeEditorSketchTab)))
                              }
                              className={`px-2 py-1.5 rounded-lg border text-left transition-colors duration-150 cursor-pointer flex items-center justify-between gap-1 ${
                                isActive
                                  ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                                  : 'bg-white hover:bg-slate-100/80 text-slate-700 border-slate-200/90 font-medium'
                              }`}
                            >
                              <span className="text-[10px] truncate">{opt.label}</span>
                              <span
                                className={`text-[9px] px-1 py-0.5 rounded font-mono tabular-nums shrink-0 ${
                                  isActive ? 'bg-rose-700 text-white' : 'bg-slate-50 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {opt.badge}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {activeEditorSketchTab === 'none' && (
                        <div className="text-center py-1.5 text-[10.5px] text-slate-500 bg-white rounded-lg border border-dashed border-slate-200">
                          పైన ఉన్న ఆప్షన్లలో ఒక ఆప్షన్‌ను సెలెక్ట్ చేయండి — ఆ ఆప్షన్ ఇక్కడ ఓపెన్ అవుతుంది.
                        </div>
                      )}

                      {/* Top Row: Sync Option, Auto-Align Option & Font Style */}
                      {(activeEditorSketchTab === 'sync-style' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <label
                            htmlFor="sync-north-checkbox"
                            className={`flex items-center gap-2 text-[11px] font-medium px-3 py-1.5 rounded-lg border cursor-pointer select-none transition-colors ${
                              syncNorthWithMap
                                ? 'bg-rose-50/70 text-rose-800 border-rose-200 font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              id="sync-north-checkbox"
                              checked={syncNorthWithMap}
                              onChange={(e) => handleToggleSyncNorth(e.target.checked)}
                              className="rounded accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                            />
                            Sync North with Map (మ్యాప్‌తో పాటు కంపాస్ స్టాండర్డ్ డైరెక్షన్‌లో తిరుగును)
                          </label>

                          <label
                            htmlFor="auto-align-boundaries-checkbox"
                            title="మ్యాప్ రొటేషన్ చేసినప్పుడు బౌండరీలు మరియు కొలతలు ఆటోమేటిక్‌గా అలైన్ అవుతాయి"
                            className={`flex items-center gap-2 text-[11px] font-medium px-3 py-1.5 rounded-lg border cursor-pointer select-none transition-colors ${
                              autoAlignBoundariesWithMap
                                ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              id="auto-align-boundaries-checkbox"
                              checked={autoAlignBoundariesWithMap}
                              onChange={(e) => setAutoAlignBoundariesWithMap(e.target.checked)}
                              className="rounded accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                            />
                            Auto-Align Boundaries & Dims (బౌండరీలు & కొలతలు ఆటో-అలైన్)
                          </label>

                          {/* Boundaries & House Measurements Font Style (Bold కాకుండా) */}
                          <div className="flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] ml-auto">
                            <span className="text-slate-500 font-medium mr-1">Style:</span>
                            <button
                              type="button"
                              onClick={() => handleBoundaryFontWeightChange('normal')}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                                (doc.boundaries.boundaryFontWeight || 'normal') === 'normal'
                                  ? 'bg-slate-900 text-white font-semibold'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                              title="బౌండరీలు మరియు హౌస్ కొలతలు Bold కాకుండా సాధారణ వెయిట్‌తో కనిపిస్తాయి"
                            >
                              Normal (సాధారణ)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBoundaryFontWeightChange('bold')}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                                doc.boundaries.boundaryFontWeight === 'bold'
                                  ? 'bg-rose-700 text-white font-semibold'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              Bold
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Map Rotation */}
                      {(activeEditorSketchTab === 'map-rotation' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                              <RotateCw className="w-3 h-3 text-rose-700" />
                              Map Rotation:
                            </label>
                            <span className="text-[11px] font-bold text-rose-700 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.mapRotation || 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="359"
                            value={doc.boundaries.mapRotation || 0}
                            onChange={(e) => handleMapRotation(parseInt(e.target.value, 10))}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
                          />
                          <div className="flex items-center justify-between gap-1 text-[9.5px]">
                            {[
                              { label: '0°', deg: 0, title: 'Standard North Up (0°)' },
                              { label: '90°', deg: 90, title: '90° Standard Direction' },
                              { label: '180°', deg: 180, title: '180° Standard Direction' },
                              { label: '270°', deg: 270, title: '270° Standard Direction' },
                              { label: '360°', deg: 360, title: '360° Full Standard Rotation' },
                            ].map(({ label, deg, title }) => {
                              const currentRot = doc.boundaries.mapRotation || 0;
                              const isSelected = deg === 360 ? currentRot === 0 : currentRot === deg;
                              return (
                                <button
                                  key={deg}
                                  type="button"
                                  title={title}
                                  onClick={() => handleMapRotation(deg === 360 ? 0 : deg)}
                                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer border tabular-nums ${
                                    isSelected
                                      ? 'bg-rose-700 text-white border-rose-700'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={handleAlignBoundariesToCurrentRotation}
                              title="Align Boundaries & Dimensions with current Map rotation"
                              className="px-2 py-0.5 rounded font-semibold cursor-pointer border bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 flex items-center gap-1 ml-auto"
                            >
                              <RefreshCw className="w-2.5 h-2.5 text-amber-700" />
                              Align
                            </button>
                          </div>
                        </div>
                      )}

                      {/* North Rotation & Symbol Style */}
                      {(activeEditorSketchTab === 'north-symbol' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                              <Compass className="w-3 h-3 text-slate-700" />
                              North Symbol & Rotation:
                            </label>
                            <span className="text-[11px] font-bold text-slate-800 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.northRotation || 0}°
                            </span>
                          </div>

                          <div className="grid grid-cols-4 gap-1 text-[10px]">
                            {[
                              { id: 'cadastral', label: 'డీడ్ సర్వే' },
                              { id: 'compass', label: 'కంపాస్' },
                              { id: 'architectural', label: 'ఆర్కిటెక్ట్' },
                              { id: 'minimal', label: 'సింపుల్' },
                            ].map(({ id, label }) => {
                              const currentStyle = doc.boundaries.northSymbolStyle || 'cadastral';
                              const isSelected = currentStyle === id;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setDoc({ ...doc, boundaries: { ...doc.boundaries, northSymbolStyle: id as any } })}
                                  className={`px-1 py-1 rounded text-center font-bold cursor-pointer border transition-colors ${
                                    isSelected
                                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                  title={label}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>

                          <input
                            type="range"
                            min="0"
                            max="359"
                            value={doc.boundaries.northRotation || 0}
                            onChange={(e) => handleNorthRotation(parseInt(e.target.value, 10))}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                          />
                          <div className="flex items-center justify-between gap-1 text-[9.5px]">
                            {[
                              { label: 'N (0°)', deg: 0 },
                              { label: 'E (90°)', deg: 90 },
                              { label: 'S (180°)', deg: 180 },
                              { label: 'W (270°)', deg: 270 },
                              { label: '360°', deg: 360 },
                            ].map(({ label, deg }) => {
                              const targetDeg = deg === 360 ? 0 : deg;
                              const currentNorth = doc.boundaries.northRotation || 0;
                              const isSelected = deg === 360 ? currentNorth === 0 : currentNorth === targetDeg;
                              return (
                                <button
                                  key={deg}
                                  type="button"
                                  onClick={() => handleNorthRotation(targetDeg)}
                                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer border tabular-nums ${
                                    isSelected
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Move Plot Map Position (Left / Right / Top / Bottom) */}
                      {(activeEditorSketchTab === 'move-map' || activeEditorSketchTab === 'all') && (
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                              <Move className="w-3.5 h-3.5 text-slate-700" />
                              Move Plot Map (ప్లాట్ మ్యాప్ మూవ్):
                            </label>
                            <span className="text-[10.5px] font-bold text-slate-800 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              X: {doc.boundaries.mapOffsetX || 0}, Y: {doc.boundaries.mapOffsetY || 0}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    mapOffsetX: Math.max(-250, (doc.boundaries.mapOffsetX || 0) - 10),
                                  },
                                })
                              }
                              title="Move Plot Map Left (ఎడమవైపుకు జరపండి)"
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ArrowLeft className="w-3 h-3" />
                              Left
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    mapOffsetY: Math.max(-250, (doc.boundaries.mapOffsetY || 0) - 10),
                                  },
                                })
                              }
                              title="Move Plot Map Top / Up (పైకి జరపండి)"
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ArrowUp className="w-3 h-3" />
                              Top
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    mapOffsetY: Math.min(250, (doc.boundaries.mapOffsetY || 0) + 10),
                                  },
                                })
                              }
                              title="Move Plot Map Bottom / Down (కిందికి జరపండి)"
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ArrowDown className="w-3 h-3" />
                              Bottom
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    mapOffsetX: Math.min(250, (doc.boundaries.mapOffsetX || 0) + 10),
                                  },
                                })
                              }
                              title="Move Plot Map Right (కుడివైపుకు జరపండి)"
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              Right
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    mapOffsetX: 0,
                                    mapOffsetY: 0,
                                  },
                                })
                              }
                              title="Center Map Position (మ్యాప్ స్థానాన్ని రీసెట్ చేయండి)"
                              className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Center
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[220px]">
                            <div className="flex items-center gap-1.5 flex-1 min-w-[100px]">
                              <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">L ↔ R:</span>
                              <input
                                type="range"
                                min="-250"
                                max="250"
                                step="5"
                                value={doc.boundaries.mapOffsetX || 0}
                                onChange={(e) =>
                                  setDoc({
                                    ...doc,
                                    boundaries: { ...doc.boundaries, mapOffsetX: parseInt(e.target.value, 10) },
                                  })
                                }
                                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                              />
                            </div>
                            <div className="flex items-center gap-1.5 flex-1 min-w-[100px]">
                              <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">T ↕ B:</span>
                              <input
                                type="range"
                                min="-250"
                                max="250"
                                step="5"
                                value={doc.boundaries.mapOffsetY || 0}
                                onChange={(e) =>
                                  setDoc({
                                    ...doc,
                                    boundaries: { ...doc.boundaries, mapOffsetY: parseInt(e.target.value, 10) },
                                  })
                                }
                                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Plot Box Straight / Cross Adjustment Controls */}
                      {(activeEditorSketchTab === 'box-shape' || activeEditorSketchTab === 'all') && (
                        <BoxShapeControls
                          boundaries={doc.boundaries}
                          onChange={(updatedBoundaries) => setDoc({ ...doc, boundaries: updatedBoundaries })}
                          compact
                        />
                      )}

                      {/* Map Scale */}
                      {(activeEditorSketchTab === 'map-scale' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700">Map Scale:</label>
                            <span className="text-[11px] font-bold text-slate-800 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.sketchScale ?? 100}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="50"
                            max="150"
                            step="1"
                            value={doc.boundaries.sketchScale ?? 100}
                            onChange={(e) => setDoc({ ...doc, boundaries: { ...doc.boundaries, sketchScale: parseInt(e.target.value, 10) } })}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
                          />
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => setDoc({ ...doc, boundaries: { ...doc.boundaries, sketchScale: 100 } })}
                              className="text-[9.5px] text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Reset (100%)
                            </button>
                          </div>
                        </div>
                      )}

                      {/* House Map Scale */}
                      {(activeEditorSketchTab === 'house-scale' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                              <Home className="w-3 h-3 text-rose-700" />
                              House Map Scaling (ఇంటి మ్యాప్ సైజు):
                            </label>
                            <span className="text-[11px] font-bold text-rose-700 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="40"
                            max="220"
                            step="5"
                            value={doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              setDoc({
                                ...doc,
                                boundaries: { ...doc.boundaries, houseMapScale: val, houseScale: val },
                              });
                            }}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
                          />
                          <div className="flex items-center justify-between text-[9.5px]">
                            <div className="flex items-center gap-1">
                              {[50, 75, 100, 125, 150, 180].map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() =>
                                    setDoc({
                                      ...doc,
                                      boundaries: { ...doc.boundaries, houseMapScale: v, houseScale: v },
                                    })
                                  }
                                  className={`px-1.5 py-0.5 rounded border cursor-pointer tabular-nums ${
                                    (doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100) === v
                                      ? 'bg-rose-700 text-white border-rose-700 font-bold'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
                                  }`}
                                >
                                  {v}%
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: { ...doc.boundaries, houseMapScale: 100, houseScale: 100 },
                                })
                              }
                              className="text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Reset (100%)
                            </button>
                          </div>

                          {/* Quick Position Selector (Matching reference image exactly) */}
                          <div className="pt-2 mt-1 border-t border-slate-200/90 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10.5px] font-bold text-slate-700 tracking-wide uppercase">
                                QUICK POSITION SELECTOR (స్థానం మార్చడానికి క్లిక్ చేయండి):
                              </span>
                              <div className="border border-rose-300 bg-white px-2 py-0.5 rounded text-rose-600 font-bold text-[10px] font-mono tracking-wider shadow-2xs">
                                CURRENT :&nbsp;&nbsp;{(() => {
                                  const cur = doc.property.houses?.[0]?.position || doc.property.house?.position || 'center';
                                  const map: Record<string, string> = {
                                    'center': 'CENTER',
                                    'north-west': 'NW',
                                    'north': 'NORTH',
                                    'north-east': 'NE',
                                    'west': 'WEST',
                                    'east': 'EAST',
                                    'south-west': 'SW',
                                    'south': 'SOUTH',
                                    'south-east': 'SE',
                                    'custom': 'CUSTOM',
                                  };
                                  return map[cur] || cur.toUpperCase();
                                })()}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                              {[
                                { id: 'north-west', icon: '↖', label: 'NW (వాయువ్యం)' },
                                { id: 'north', icon: '↑', label: 'North (ఉత్తరం)' },
                                { id: 'north-east', icon: '↗', label: 'NE (ఈశాన్యం)' },
                                { id: 'west', icon: '←', label: 'West (పడమర)' },
                                { id: 'center', icon: '🎯', label: 'Center (మధ్యలో)' },
                                { id: 'east', icon: '➡️', label: 'East (తూర్పు)' },
                                { id: 'south-west', icon: '↙', label: 'SW (నైరుతి)' },
                                { id: 'south', icon: '↓', label: 'South (దక్షిణం)' },
                                { id: 'south-east', icon: '↘', label: 'SE (ఆగ్నేయం)' },
                                { id: 'custom', icon: '📐', label: 'Custom (సందులు)' },
                              ].map((opt) => {
                                const cur = doc.property.houses?.[0]?.position || doc.property.house?.position || 'center';
                                const isSelected = cur === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      const currentHouses = doc.property.houses && doc.property.houses.length > 0
                                        ? [...doc.property.houses]
                                        : [doc.property.house || { widthFeet: 24, lengthFeet: 36, position: 'center' }];
                                      const updatedPrimary = {
                                        ...currentHouses[0],
                                        position: opt.id as HouseDetails['position'],
                                      };
                                      currentHouses[0] = updatedPrimary;
                                      setDoc({
                                        ...doc,
                                        property: {
                                          ...doc.property,
                                          house: updatedPrimary,
                                          houses: currentHouses,
                                        },
                                      });
                                    }}
                                    className={`py-1.5 px-1.5 rounded-lg border text-[10.5px] font-semibold text-center flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#0B132B] text-white border-[#0B132B] shadow-sm font-bold'
                                        : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-300 shadow-2xs'
                                    }`}
                                  >
                                    <span className="text-xs leading-none shrink-0">{opt.icon}</span>
                                    <span className="truncate">{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Move House Position (Only shown when Custom / సందులు is selected) */}
                            {(() => {
                              const primaryHouse = doc.property.houses?.[0] || doc.property.house;
                              if ((primaryHouse?.position || 'center') !== 'custom') return null;
                              const updateOffset = (patch: { offsetX?: number; offsetY?: number }) => {
                                const currentHouses = doc.property.houses && doc.property.houses.length > 0
                                  ? [...doc.property.houses]
                                  : [doc.property.house || { widthFeet: 24, lengthFeet: 36, position: 'center' }];
                                const updatedPrimary = {
                                  ...currentHouses[0],
                                  ...(patch.offsetX !== undefined ? { offsetX: patch.offsetX } : {}),
                                  ...(patch.offsetY !== undefined ? { offsetY: patch.offsetY } : {}),
                                };
                                currentHouses[0] = updatedPrimary;
                                setDoc({
                                  ...doc,
                                  property: {
                                    ...doc.property,
                                    house: updatedPrimary,
                                    houses: currentHouses,
                                  },
                                });
                              };

                              return (
                                <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 flex flex-col gap-2 mt-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1.5">
                                      <Move className="w-3 h-3 text-slate-700" />
                                      Move House Position:
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                                        X: {primaryHouse?.offsetX || 0}, Y: {primaryHouse?.offsetY || 0}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => updateOffset({ offsetX: 0, offsetY: 0 })}
                                        className="text-[9.5px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer flex items-center gap-1 shadow-2xs hover:bg-slate-50 transition-colors"
                                        title="Center House Position"
                                      >
                                        <RotateCcw className="w-2.5 h-2.5" />
                                        Center
                                      </button>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-4 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateOffset({
                                          offsetX: Math.max(-250, (primaryHouse?.offsetX || 0) - 10),
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                    >
                                      <ArrowLeft className="w-3 h-3" />
                                      Left
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateOffset({
                                          offsetY: Math.max(-250, (primaryHouse?.offsetY || 0) - 10),
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                      Top
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateOffset({
                                          offsetY: Math.min(250, (primaryHouse?.offsetY || 0) + 10),
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                      Bottom
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateOffset({
                                          offsetX: Math.min(250, (primaryHouse?.offsetX || 0) + 10),
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                    >
                                      Right
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-semibold text-slate-600 whitespace-nowrap">L ↔ R:</span>
                                      <input
                                        type="range"
                                        min="-250"
                                        max="250"
                                        step="5"
                                        value={primaryHouse?.offsetX || 0}
                                        onChange={(e) =>
                                          updateOffset({
                                            offsetX: parseInt(e.target.value, 10),
                                          })
                                        }
                                        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-semibold text-slate-600 whitespace-nowrap">T ↕ B:</span>
                                      <input
                                        type="range"
                                        min="-250"
                                        max="250"
                                        step="5"
                                        value={primaryHouse?.offsetY || 0}
                                        onChange={(e) =>
                                          updateOffset({
                                            offsetY: parseInt(e.target.value, 10),
                                          })
                                        }
                                        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      )}

                      {/* Deed Text Scale */}
                      {(activeEditorSketchTab === 'deed-scale' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700">Deed Text Scale:</label>
                            <span className="text-[11px] font-bold text-slate-800 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.deedMatterScale ?? doc.boundaries.textScale ?? 100}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="50"
                            max="160"
                            step="2"
                            value={doc.boundaries.deedMatterScale ?? doc.boundaries.textScale ?? 100}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              setDoc({
                                ...doc,
                                boundaries: {
                                  ...doc.boundaries,
                                  textScale: val,
                                  deedMatterScale: val,
                                  partiesScale: doc.boundaries.partiesScale ?? val,
                                },
                              });
                            }}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                          />
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    textScale: 100,
                                    deedMatterScale: 100,
                                    partiesScale: 100,
                                  },
                                })
                              }
                              className="text-[9.5px] text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Reset (100%)
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Unified Plot & House Badge Scaling Control */}
                      {(activeEditorSketchTab === 'badge-scale' || activeEditorSketchTab === 'all') && (
                        <div className="flex flex-col gap-1.5 bg-white p-2.5 rounded-lg border border-slate-200/90">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700">
                              Plot & House Badge Scale (ప్లాట్ & ఇంటి బ్యాడ్జ్ సైజు):
                            </label>
                            <span className="text-[11px] font-bold text-rose-700 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                              {doc.boundaries.plotTextScale ?? 100}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="40"
                            max="250"
                            step="5"
                            value={doc.boundaries.plotTextScale ?? 100}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              setDoc({
                                ...doc,
                                boundaries: {
                                  ...doc.boundaries,
                                  plotTextScale: val,
                                  houseBadgeScale: val,
                                },
                              });
                            }}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
                          />
                          <div className="flex items-center justify-between text-[9.5px]">
                            <div className="flex items-center gap-1.5">
                              {[60, 80, 100, 130, 160].map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() =>
                                    setDoc({
                                      ...doc,
                                      boundaries: {
                                        ...doc.boundaries,
                                        plotTextScale: v,
                                        houseBadgeScale: v,
                                      },
                                    })
                                  }
                                  className={`px-1.5 py-0.5 rounded border cursor-pointer tabular-nums ${
                                    (doc.boundaries.plotTextScale ?? 100) === v
                                      ? 'bg-rose-700 text-white border-rose-700 font-bold'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
                                  }`}
                                >
                                  {v}%
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDoc({
                                  ...doc,
                                  boundaries: {
                                    ...doc.boundaries,
                                    plotTextScale: 100,
                                    houseBadgeScale: 100,
                                  },
                                })
                              }
                              className="text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Reset (100%)
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {sketchViewMode === 'side-by-side' && manualSketchImage ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        {/* Left: Original Handwritten Drawing Photo */}
                        <div className="bg-slate-900 text-white rounded-xl p-3 space-y-2 border border-slate-800 shadow-md">
                          <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-800">
                            <span className="font-bold flex items-center gap-1.5 text-rose-300">
                              <Camera className="w-3.5 h-3.5" />
                              Original Handwritten Sketch (చేతి రాత)
                            </span>
                            <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                              Reference Photo
                            </span>
                          </div>
                          <div className="relative rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center p-2 min-h-[300px]">
                            <img
                              src={manualSketchImage}
                              alt="Handwritten Sketch"
                              className="max-h-[360px] w-full object-contain rounded"
                            />
                          </div>
                          <p className="text-[10px] text-slate-400 text-center">
                            Handwritten sketch uploaded by user / మీరు అప్‌లోడ్ చేసిన ఒరిజినల్ డ్రాయింగ్
                          </p>
                        </div>

                        {/* Right: Exact CAD Vector Drawing */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs px-1">
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                              <Compass className="w-3.5 h-3.5 text-rose-600" />
                              Generated CAD Drawing (కంప్యూటర్ స్కెచ్)
                            </span>
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              100% Accurate
                            </span>
                          </div>
                          <PropertySketch
                            property={doc.property}
                            boundaries={doc.boundaries}
                            showOverlay={false}
                          />
                        </div>
                      </div>
                    ) : (
                      <PropertySketch
                        property={doc.property}
                        boundaries={doc.boundaries}
                        overlayImage={manualSketchImage || undefined}
                        overlayOpacity={overlayOpacity}
                        showOverlay={sketchViewMode === 'overlay' && !!manualSketchImage}
                      />
                    )}
                  </div>

                  {/* Quick Sketch Legend */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 pt-2 border-t border-slate-100 font-medium">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-rose-100 border border-rose-300"></span>
                      <span>Area Under Regn: {doc.property.areaSqYards || 0} Yds</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-300"></span>
                      <span>
                        Road: {doc.boundaries.roadSides.length > 0 ? doc.boundaries.roadSides.join(', ') : 'None'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Output Legal Text Preview Card */}
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        Legal Description Output Text
                      </span>
                      <span className="text-[10.5px] text-slate-500 font-medium">
                        Uppercase Deed Format · Auto-synced
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <label className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useSaleDeedFormat}
                          onChange={(e) => setUseSaleDeedFormat(e.target.checked)}
                          className="rounded border-slate-300 text-rose-700 focus:ring-rose-700"
                        />
                        SALE DEED FORMAT
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          let executantText = legalDesc.executantText;
                          if (useSaleDeedFormat) {
                            // Apply specific format
                            executantText = `THIS SALE DEED is made and executed on ${new Date().toLocaleDateString()} at S.R.O. Sircilla, District:Rajanna Sircilla, State:Telangana by:-
${legalDesc.executantText} (Hereinafter called the "VENDOR/S") of the ONE PART.`;
                          }
                          const fullLegalText = `${legalDesc.title}\n\n${legalDesc.propertyDescription}\n\nEXECUTANT/S: ${executantText}\n\nCLAIMANT/S: ${legalDesc.claimantText}`.toUpperCase();
                          navigator.clipboard.writeText(fullLegalText);
                          setCopiedLegalText(true);
                          setTimeout(() => setCopiedLegalText(false), 2000);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md border border-slate-200/80 transition-colors cursor-pointer"
                        title="Copy text in Capital Letters"
                      >
                        {copiedLegalText ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span className="text-emerald-800">COPIED</span>
                          </>
                        ) : (
                          <>
                            <FileText className="w-3.5 h-3.5 text-slate-600" />
                            <span>COPY TEXT</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs leading-relaxed text-slate-900 font-serif uppercase tracking-normal select-all">
                    <p className="font-bold text-center border-b border-slate-200 pb-1.5 mb-2.5 tracking-wider uppercase text-slate-900">
                      {legalDesc.title.toUpperCase()}
                    </p>
                    <p className="mb-2.5 uppercase font-medium leading-relaxed text-slate-900">
                      {legalDesc.propertyDescription.toUpperCase()}
                    </p>
                    <div className="space-y-1 pt-2 border-t border-slate-200/70 text-[11px] text-slate-700 uppercase">
                      <p className="whitespace-pre-wrap">
                        <span className="font-bold text-slate-900">EXECUTANT/S: </span>
                        {legalDesc.executantText.toUpperCase()}
                      </p>
                      <p className="whitespace-pre-wrap">
                        <span className="font-bold text-slate-900">CLAIMANT/S: </span>
                        {legalDesc.claimantText.toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-400">
                      Auto-syncs in CAPITAL LETTERS with registration document
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer transition-all"
                      >
                        Open Full Document
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Library Modal */}
      <SavedPlansModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        initialTab={libraryInitialTab}
        onSaveCurrentPlan={handleSavePlan}
        onLoadPlan={(plan) => {
          setDoc(plan);
          showToast(`Loaded "${plan.title}"`);
        }}
        currentPlan={doc}
      />

      {/* Manual Handwritten Sketch / PDF Upload & AI Drawing Modal */}
      <ManualSketchUploadModal
        isOpen={isManualUploadOpen}
        onClose={() => setIsManualUploadOpen(false)}
        currentPlan={doc}
        onApplyPlan={(updatedPlan, sketchImageUrl) => {
          setDoc(updatedPlan);
          setManualSketchImage(sketchImageUrl);
          setSketchViewMode('side-by-side');
          showToast('చేతితో గీసిన ప్లాన్ వివరాలు ఆటోమేటిక్‌గా అప్లై చేయబడ్డాయి (Sketch & Dimensions Applied)!');
          const sketchElement = document.getElementById('live-sketch-panel');
          if (sketchElement) {
            sketchElement.scrollIntoView({ behavior: 'smooth' });
          }
        }}
      />
    </div>
  );
}
