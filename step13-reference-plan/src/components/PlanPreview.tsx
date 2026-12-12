import React, { useRef, useState } from 'react';
import { PlanDocument, ValidationIssue, BoundaryDimensions, PropertyDetails, HouseDetails } from '../types';
import { PropertySketch } from './PropertySketch';
import { BoxShapeControls } from './BoxShapeControls';
import { generateLegalDescription, rotateBoundariesByQuarterTurns, parseDimension } from '../utils/dimensionUtils';
import { Printer, Edit3, AlertTriangle, FileCheck, RefreshCw, RotateCw, RotateCcw, Compass, Split, Sparkles, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Move, Home, Eye } from 'lucide-react';
import { toTeluguText } from '../utils/teluguTranslation';

interface PlanPreviewProps {
  document: PlanDocument;
  validationIssues: ValidationIssue[];
  onEdit: () => void;
  onSave: () => void;
  onNewPlan: () => void;
  onUpdateBoundaries?: (boundaries: BoundaryDimensions) => void;
  onUpdateProperty?: (property: PropertyDetails) => void;
}

export const PlanPreview: React.FC<PlanPreviewProps> = ({
  document: doc,
  validationIssues,
  onEdit,
  onSave,
  onNewPlan,
  onUpdateBoundaries,
  onUpdateProperty,
}) => {
  const printContainerRef = useRef<HTMLDivElement>(null);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [syncNorthWithMap, setSyncNorthWithMap] = useState(true);
  const [autoAlignBoundariesWithMap, setAutoAlignBoundariesWithMap] = useState(true);
  const [isTelugu, setIsTelugu] = useState(false);
  const [activeAdjustmentTab, setActiveAdjustmentTab] = useState<
    | 'none'
    | 'sync-style'
    | 'plot-options'
    | 'map-rotation'
    | 'north-symbol'
    | 'move-map'
    | 'box-shape'
    | 'map-scale'
    | 'house-scale'
    | 'boundary-scale'
    | 'dimension-scale'
    | 'road-scale'
    | 'badge-scale'
    | 'matter-scale'
    | 'all'
  >('map-rotation');

  const translateToTelugu = (text: string) => {
    return toTeluguText(text);
  };

  const handleToggleSyncNorth = (checked: boolean) => {
    setSyncNorthWithMap(checked);
    if (checked && onUpdateBoundaries) {
      const currentMapRot = doc.boundaries.mapRotation || 0;
      onUpdateBoundaries({
        ...doc.boundaries,
        northRotation: currentMapRot,
      });
    }
  };

  const handlePreviewMapRotation = (angleInput: number) => {
    if (!onUpdateBoundaries) return;
    const newAngle = ((Math.round(angleInput) % 360) + 360) % 360;

    if (syncNorthWithMap) {
      onUpdateBoundaries({
        ...doc.boundaries,
        mapRotation: newAngle,
        northRotation: newAngle,
      });
    } else {
      onUpdateBoundaries({
        ...doc.boundaries,
        mapRotation: newAngle,
      });
    }
  };

  const handlePreviewNorthRotation = (angleInput: number) => {
    if (!onUpdateBoundaries) return;
    const newAngle = ((Math.round(angleInput) % 360) + 360) % 360;

    if (syncNorthWithMap) {
      onUpdateBoundaries({
        ...doc.boundaries,
        northRotation: newAngle,
        mapRotation: newAngle,
      });
    } else {
      onUpdateBoundaries({
        ...doc.boundaries,
        northRotation: newAngle,
      });
    }
  };

  const handlePreviewAlignBoundaries = () => {
    if (!onUpdateBoundaries) return;
    const currentMapRot = doc.boundaries.mapRotation || 0;
    const quarterTurn = Math.round(currentMapRot / 90) % 4;
    const turns = ((quarterTurn % 4) + 4) % 4;
    const shifted = rotateBoundariesByQuarterTurns(doc.boundaries, turns === 0 ? 1 : turns);
    onUpdateBoundaries({
      ...shifted,
      mapRotation: 0,
    });
  };

  const handleQuickHousePosition = (newPos: HouseDetails['position']) => {
    if (!onUpdateProperty) return;
    const currentHouses = doc.property.houses && doc.property.houses.length > 0
      ? [...doc.property.houses]
      : [doc.property.house || { widthFeet: 24, lengthFeet: 36, position: 'center' }];

    const updatedPrimary: HouseDetails = {
      ...currentHouses[0],
      position: newPos,
    };
    currentHouses[0] = updatedPrimary;

    onUpdateProperty({
      ...doc.property,
      house: updatedPrimary,
      houses: currentHouses,
    });
  };

  const handleHouseOffset = (patch: { offsetX?: number; offsetY?: number }) => {
    if (!onUpdateProperty) return;
    const currentHouses = doc.property.houses && doc.property.houses.length > 0
      ? [...doc.property.houses]
      : [doc.property.house || { widthFeet: 24, lengthFeet: 36, position: 'center' }];

    const updatedPrimary: HouseDetails = {
      ...currentHouses[0],
      ...(patch.offsetX !== undefined ? { offsetX: patch.offsetX } : {}),
      ...(patch.offsetY !== undefined ? { offsetY: patch.offsetY } : {}),
    };
    currentHouses[0] = updatedPrimary;

    onUpdateProperty({
      ...doc.property,
      house: updatedPrimary,
      houses: currentHouses,
    });
  };

  const { executantText, claimantText, details } = generateLegalDescription(doc);

  const errors = validationIssues.filter((i) => i.severity === 'error');
  const warnings = validationIssues.filter((i) => i.severity === 'warning');
  const hasErrors = errors.length > 0;

  const handlePrint = () => {
    if (hasErrors) {
      setShowWarningModal(true);
      return;
    }
    window.print();
  };

  return (
    <div className="flex flex-col lg:flex-row items-start gap-6 print:block print:m-0 print:p-0 print:w-full">
      {/* ================= LEFT SIDE: ALL OPTIONS & ACTIONS ================= */}
      <div className="w-full lg:w-[370px] xl:w-[410px] shrink-0 space-y-3.5 print:hidden lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto studio-scroll lg:pr-1.5">
        {/* Quick Map Adjustments: Selectable Option Tabs */}
        {onUpdateBoundaries && (
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3 text-xs">
            {/* 1. Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <span className="font-bold text-slate-900 uppercase tracking-wider text-[10.5px] flex items-center gap-1.5">
                <RotateCw className="w-3.5 h-3.5 text-rose-700" />
                Sketch Options
              </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveAdjustmentTab((prev) => (prev === 'all' ? 'none' : 'all'))}
                className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-md border cursor-pointer transition-colors ${
                  activeAdjustmentTab === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {activeAdjustmentTab === 'all' ? 'Collapse All (మూసివేయి)' : 'Show All (అన్నీ చూపు)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateBoundaries({
                    ...doc.boundaries,
                    mapRotation: 0,
                    northRotation: 0,
                    mapOffsetX: 0,
                    mapOffsetY: 0,
                    boxShapeMode: 'auto',
                    boxAlignH: 'center',
                    boxAlignV: 'center',
                    boxStraightSides: { west: false, east: false, north: false, south: false },
                    boxSkewX: 0,
                    boxSkewY: 0,
                    sketchScale: 100,
                    houseMapScale: 100,
                    houseScale: 100,
                    boundaryScale: 100,
                    dimensionScale: 100,
                    roadScale: 100,
                    textScale: 100,
                    plotTextScale: 100,
                    houseBadgeScale: 100,
                  })
                }
                className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-md cursor-pointer transition-colors"
              >
                Reset All (రీసెట్)
              </button>
            </div>
          </div>

          {/* 2. Ordered Option Selector Buttons (2 Columns inside Left Sidebar) */}
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'sync-style', label: 'Sync & Style', badge: (doc.boundaries.boundaryFontWeight || 'normal') === 'bold' ? 'Bold' : 'Normal' },
              { id: 'plot-options', label: 'Plot Options', badge: doc.boundaries.dualPlot?.enabled ? 'Dual' : doc.boundaries.highlightBoundaryRed ? 'Red' : 'Std' },
              { id: 'map-rotation', label: 'Map Rotation', badge: `${doc.boundaries.mapRotation || 0}°` },
              { id: 'north-symbol', label: 'North Symbol', badge: `${doc.boundaries.northRotation || 0}°` },
              { id: 'move-map', label: 'Move Plot Map', badge: `${doc.boundaries.mapOffsetX || 0},${doc.boundaries.mapOffsetY || 0}` },
              { id: 'box-shape', label: 'Box Shape', badge: (doc.boundaries.boxShapeMode || 'auto').toUpperCase() },
              { id: 'map-scale', label: 'Map Scale', badge: `${doc.boundaries.sketchScale ?? 100}%` },
              { id: 'house-scale', label: 'House Map Scale', badge: `${doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}%` },
              { id: 'boundary-scale', label: 'Boundaries Scale', badge: `${doc.boundaries.boundaryScale ?? 100}%` },
              { id: 'dimension-scale', label: 'Dimensions Scale', badge: `${doc.boundaries.dimensionScale ?? 100}%` },
              { id: 'road-scale', label: 'Road Scale', badge: `${doc.boundaries.roadScale ?? 100}%` },
              { id: 'badge-scale', label: 'Plot & House Scale', badge: `${doc.boundaries.plotTextScale ?? 100}%` },
              { id: 'matter-scale', label: 'Doc Matter Scale', badge: `${doc.boundaries.textScale ?? 100}%` },
            ].map((opt) => {
              const isActive = activeAdjustmentTab === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveAdjustmentTab((prev) => (prev === opt.id ? 'none' : (opt.id as typeof activeAdjustmentTab)))}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs font-semibold'
                      : 'bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 border-slate-200/90 font-medium'
                  }`}
                >
                  <span className="text-[10.5px] truncate">{opt.label}</span>
                  <span
                    className={`text-[9.5px] px-1.5 py-0.5 rounded font-mono tabular-nums shrink-0 ${
                      isActive ? 'bg-rose-700 text-white' : 'bg-white text-slate-600 border border-slate-200/90'
                    }`}
                  >
                    {opt.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3. Selected Option Content Panel */}
          {activeAdjustmentTab === 'none' && (
            <div className="text-center py-2 text-[11px] text-slate-500 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
              పైన ఉన్న ఆప్షన్లలో మీకు కావలసిన ఆప్షన్‌ను సెలెక్ట్ చేయండి — ఆ ఆప్షన్ సెట్టింగ్స్ ఇక్కడ కనిపిస్తాయి.
            </div>
          )}

          {(activeAdjustmentTab === 'sync-style' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-wrap items-center gap-2 bg-[#F8FAFC] p-2.5 rounded-lg border border-slate-200/90">
              <label
                htmlFor="preview-sync-north-checkbox"
                className={`flex items-center gap-2 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border cursor-pointer select-none transition-colors ${
                  syncNorthWithMap
                    ? 'bg-rose-50/70 text-rose-800 border-rose-200 font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  id="preview-sync-north-checkbox"
                  checked={syncNorthWithMap}
                  onChange={(e) => handleToggleSyncNorth(e.target.checked)}
                  className="rounded accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                />
                Sync North with Map (మ్యాప్‌తో పాటు కంపాస్ స్టాండర్డ్ డైరెక్షన్‌లో తిరుగును)
              </label>

              <label
                htmlFor="preview-auto-align-checkbox"
                className={`flex items-center gap-2 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border cursor-pointer select-none transition-colors ${
                  autoAlignBoundariesWithMap
                    ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  id="preview-auto-align-checkbox"
                  checked={autoAlignBoundariesWithMap}
                  onChange={(e) => setAutoAlignBoundariesWithMap(e.target.checked)}
                  className="rounded accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                />
                Auto-Align Boundaries & Dims (బౌండరీలు & కొలతలు ఆటో-అలైన్)
              </label>

              <div className="flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200/90 text-[11px] ml-auto">
                <span className="text-slate-500 font-medium mr-1">Style:</span>
                <button
                  type="button"
                  onClick={() => onUpdateBoundaries({ ...doc.boundaries, boundaryFontWeight: 'normal' })}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                    (doc.boundaries.boundaryFontWeight || 'normal') === 'normal'
                      ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title="బౌండరీలు మరియు హౌస్ కొలతలు Bold కాకుండా సాధారణ వెయిట్‌తో కనిపిస్తాయి"
                >
                  Normal (సాధారణ)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateBoundaries({ ...doc.boundaries, boundaryFontWeight: 'bold' })}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                    doc.boundaries.boundaryFontWeight === 'bold'
                      ? 'bg-rose-700 text-white font-semibold shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Bold
                </button>
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'plot-options' || activeAdjustmentTab === 'all') && (
            <div className="p-2.5 bg-[#F8FAFC] rounded-lg border border-slate-200/90 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Split className="w-3.5 h-3.5 text-rose-700" />
                  Plot Options:
                </span>

                <button
                  type="button"
                  onClick={() => onUpdateBoundaries({ ...doc.boundaries, highlightBoundaryRed: !doc.boundaries.highlightBoundaryRed })}
                  className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-md border flex items-center gap-1 transition-all cursor-pointer ${
                    doc.boundaries.highlightBoundaryRed
                      ? 'bg-rose-700 text-white border-rose-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="రిజిస్ట్రేషన్ ప్లాన్ ఎరుపు రంగు బోర్డర్"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${doc.boundaries.highlightBoundaryRed ? 'bg-white' : 'bg-rose-600'}`}></span>
                  <span>{doc.boundaries.highlightBoundaryRed ? 'Red Border Active' : 'Red Border (ఎరుపు అవుట్‌లైన్)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      dimensionLineStyle: doc.boundaries.dimensionLineStyle === 'arrows' ? 'standard' : 'arrows',
                    })
                  }
                  className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-md border flex items-center gap-1 transition-all cursor-pointer ${
                    doc.boundaries.dimensionLineStyle === 'arrows' || doc.boundaries.dualPlot?.enabled
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="CAD స్టైల్ యారో లైన్లు మరియు ఎక్స్‌టెన్షన్ కొలతలు"
                >
                  <span className="font-mono text-xs">↔</span>
                  <span>
                    {doc.boundaries.dimensionLineStyle === 'arrows' || doc.boundaries.dualPlot?.enabled
                      ? 'CAD Arrows Active'
                      : 'CAD Arrows (యారో లైన్లు)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const isEnabled = !doc.boundaries.dualPlot?.enabled;
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      dualPlot: {
                        enabled: isEnabled,
                        plot1No: doc.boundaries.dualPlot?.plot1No || '50',
                        plot2No: doc.boundaries.dualPlot?.plot2No || '69',
                        dividerOrientation: doc.boundaries.dualPlot?.dividerOrientation || 'horizontal',
                        dividerRatio: doc.boundaries.dualPlot?.dividerRatio || 0.5,
                        showDividerDimension: doc.boundaries.dualPlot?.showDividerDimension !== false,
                        extendDividerOutside: doc.boundaries.dualPlot?.extendDividerOutside !== false,
                        plotTextOrientation: doc.boundaries.dualPlot?.plotTextOrientation || 'vertical',
                      },
                      dimensionLineStyle: isEnabled ? 'arrows' : doc.boundaries.dimensionLineStyle,
                    });
                  }}
                  className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-md border flex items-center gap-1 transition-all cursor-pointer ${
                    doc.boundaries.dualPlot?.enabled
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{doc.boundaries.dualPlot?.enabled ? 'Dual Plot (Plot 50 & 69)' : 'Dual Plot Mode'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const updatedBoundaries: BoundaryDimensions = {
                    ...doc.boundaries,
                    northBoundary: "24' ROAD",
                    northDim: parseDimension("24'", 'Feet'),
                    southBoundary: "33' ROAD",
                    southDim: parseDimension("24'", 'Feet'),
                    westBoundary: "OPEN PLOT NO.51 OF VENDORS (45') & OPEN PLOT NOS.68 OF VENDORS (45')",
                    westDim: parseDimension("90'", 'Feet'),
                    eastBoundary: "OPEN PLOT NO.49 OF VENDORS (45') & OPEN PLOT NO.70 OF VENDORS (45')",
                    eastDim: parseDimension("90'", 'Feet'),
                    roadWidth: "24'-0\"",
                    roadSides: ['North', 'South'],
                    cornerProperty: true,
                    dimensionUnit: 'Feet',
                    highlightBoundaryRed: true,
                    dimensionLineStyle: 'arrows',
                    dualPlot: {
                      enabled: true,
                      plot1No: '50',
                      plot2No: '69',
                      dividerOrientation: 'horizontal',
                      dividerRatio: 0.5,
                      showDividerDimension: true,
                      extendDividerOutside: true,
                      plotTextOrientation: 'vertical',
                    },
                    westSegments: [
                      { name: 'OPEN PLOT NO.51 OF VENDORS', dimension: "45'" },
                      { name: 'OPEN PLOT NOS.68 OF VENDORS', dimension: "45'" },
                    ],
                    eastSegments: [
                      { name: 'OPEN PLOT NO.49 OF VENDORS', dimension: "45'" },
                      { name: 'OPEN PLOT NO.70 OF VENDORS', dimension: "45'" },
                    ],
                  };
                  onUpdateBoundaries(updatedBoundaries);
                  if (onUpdateProperty) {
                    onUpdateProperty({
                      ...doc.property,
                      plotNo: '50 & 69',
                      propertyType: 'Open Place',
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold rounded-md shadow-xs cursor-pointer transition-all ml-auto"
                title="ఫోటోలోని Plot 50 & 69, 24'x90', 2 Roads, Segmented Boundaries మరియు Red Border శాంపిల్ ను ఆటోమేటిక్ గా లోడ్ చేస్తుంది"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Load Photo Sample (ఫోటో శాంపిల్)</span>
              </button>
            </div>
          )}

          {(activeAdjustmentTab === 'map-rotation' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-rose-700" />
                  Map Rotation (మ్యాప్ రొటేషన్):
                </label>
                <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                  {doc.boundaries.mapRotation || 0}°
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="359"
                value={doc.boundaries.mapRotation || 0}
                onChange={(e) => handlePreviewMapRotation(parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
              />
              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <div className="flex flex-wrap items-center gap-1.5">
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
                        onClick={() => handlePreviewMapRotation(deg === 360 ? 0 : deg)}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer border tabular-nums transition-colors ${
                          isSelected
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handlePreviewAlignBoundaries}
                  title="Align Boundaries & Dimensions with current Map rotation"
                  className="px-2.5 py-1 rounded font-semibold cursor-pointer border bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3 text-amber-700" />
                  Align Boundaries
                </button>
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'north-symbol' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-slate-700" />
                  North Symbol & Rotation (కంపాస్ స్టైల్ & రొటేషన్):
                </label>
                <span className="text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                  {doc.boundaries.northRotation || 0}°
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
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
                      onClick={() => onUpdateBoundaries({ ...doc.boundaries, northSymbolStyle: id as any })}
                      className={`px-2 py-1 rounded text-center font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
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
                onChange={(e) => handlePreviewNorthRotation(parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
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
                      onClick={() => handlePreviewNorthRotation(targetDeg)}
                      className={`px-2.5 py-1 rounded font-semibold cursor-pointer border tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'move-map' || activeAdjustmentTab === 'all') && (
            <div className="bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Move className="w-3.5 h-3.5 text-slate-700" />
                  Move Plot Map Position:
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    X: {doc.boundaries.mapOffsetX || 0}, Y: {doc.boundaries.mapOffsetY || 0}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, mapOffsetX: 0, mapOffsetY: 0 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer flex items-center gap-1"
                    title="Center Map Position"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Center
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      mapOffsetX: Math.max(-250, (doc.boundaries.mapOffsetX || 0) - 10),
                    })
                  }
                  className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Left
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      mapOffsetY: Math.max(-250, (doc.boundaries.mapOffsetY || 0) - 10),
                    })
                  }
                  className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <ArrowUp className="w-3 h-3" />
                  Top
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      mapOffsetY: Math.min(250, (doc.boundaries.mapOffsetY || 0) + 10),
                    })
                  }
                  className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <ArrowDown className="w-3 h-3" />
                  Bottom
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoundaries({
                      ...doc.boundaries,
                      mapOffsetX: Math.min(250, (doc.boundaries.mapOffsetX || 0) + 10),
                    })
                  }
                  className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  Right
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">L ↔ R:</span>
                  <input
                    type="range"
                    min="-250"
                    max="250"
                    step="5"
                    value={doc.boundaries.mapOffsetX || 0}
                    onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, mapOffsetX: parseInt(e.target.value, 10) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">T ↕ B:</span>
                  <input
                    type="range"
                    min="-250"
                    max="250"
                    step="5"
                    value={doc.boundaries.mapOffsetY || 0}
                    onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, mapOffsetY: parseInt(e.target.value, 10) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                  />
                </div>
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'box-shape' || activeAdjustmentTab === 'all') && (
            <BoxShapeControls
              boundaries={doc.boundaries}
              onChange={onUpdateBoundaries}
            />
          )}

          {(activeAdjustmentTab === 'map-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Map Scale (మ్యాప్ సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.sketchScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, sketchScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="50"
                max="150"
                step="1"
                value={doc.boundaries.sketchScale ?? 100}
                onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, sketchScale: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[70, 85, 100, 120, 140].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, sketchScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.sketchScale ?? 100) === v
                        ? 'bg-rose-700 text-white border-rose-700 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'house-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-rose-700" />
                  House Map Scale (ఇంటి మ్యాప్ సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, houseMapScale: 100, houseScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="40"
                max="220"
                step="5"
                value={doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  onUpdateBoundaries({ ...doc.boundaries, houseMapScale: val, houseScale: val });
                }}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[50, 75, 100, 125, 150, 180].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, houseMapScale: v, houseScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.houseMapScale ?? doc.boundaries.houseScale ?? 100) === v
                        ? 'bg-rose-700 text-white border-rose-700 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 pt-0.5">
                ప్లాట్ లోపల ఇల్లు / భవనము యొక్క మ్యాప్ మరియు కొలతల సైజును (40% నుండి 220% వరకు) సులభంగా సర్దుబాటు చేయవచ్చు.
              </p>

              {/* Quick Position Selector (Matching reference image exactly) */}
              <div className="pt-2.5 mt-1 border-t border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-700 tracking-wide uppercase">
                    QUICK POSITION SELECTOR (స్థానం మార్చడానికి క్లిక్ చేయండి):
                  </span>
                  <div className="border border-rose-300 bg-white px-2.5 py-0.5 rounded text-rose-600 font-bold text-[10.5px] font-mono tracking-wider shadow-2xs">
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
                        onClick={() => handleQuickHousePosition(opt.id as HouseDetails['position'])}
                        className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold text-center flex items-center justify-center gap-1 transition-all cursor-pointer ${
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
              </div>

              {/* Move House Position (Only shown when Custom / సందులు is selected) */}
              {(() => {
                const primaryHouse = doc.property.houses?.[0] || doc.property.house;
                if ((primaryHouse?.position || 'center') !== 'custom') return null;
                return (
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/90 flex flex-col gap-2.5 mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                        <Move className="w-3.5 h-3.5 text-slate-700" />
                        Move House Position:
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                          X: {primaryHouse?.offsetX || 0}, Y: {primaryHouse?.offsetY || 0}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleHouseOffset({ offsetX: 0, offsetY: 0 })}
                          className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer flex items-center gap-1 shadow-2xs hover:bg-slate-50 transition-colors"
                          title="Center House Position"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          Center
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleHouseOffset({
                            offsetX: Math.max(-250, (primaryHouse?.offsetX || 0) - 10),
                          })
                        }
                        className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        Left
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleHouseOffset({
                            offsetY: Math.max(-250, (primaryHouse?.offsetY || 0) - 10),
                          })
                        }
                        className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      >
                        <ArrowUp className="w-3 h-3" />
                        Top
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleHouseOffset({
                            offsetY: Math.min(250, (primaryHouse?.offsetY || 0) + 10),
                          })
                        }
                        className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      >
                        <ArrowDown className="w-3 h-3" />
                        Bottom
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleHouseOffset({
                            offsetX: Math.min(250, (primaryHouse?.offsetX || 0) + 10),
                          })
                        }
                        className="px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 hover:text-slate-900 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      >
                        Right
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">L ↔ R:</span>
                        <input
                          type="range"
                          min="-250"
                          max="250"
                          step="5"
                          value={primaryHouse?.offsetX || 0}
                          onChange={(e) =>
                            handleHouseOffset({
                              offsetX: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">T ↕ B:</span>
                        <input
                          type="range"
                          min="-250"
                          max="250"
                          step="5"
                          value={primaryHouse?.offsetY || 0}
                          onChange={(e) =>
                            handleHouseOffset({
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
          )}

          {(activeAdjustmentTab === 'boundary-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Boundaries Scale (బౌండరీల సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.boundaryScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, boundaryScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="50"
                max="200"
                step="5"
                value={doc.boundaries.boundaryScale ?? 100}
                onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, boundaryScale: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[80, 100, 130, 160].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, boundaryScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.boundaryScale ?? 100) === v
                        ? 'bg-rose-700 text-white border-rose-700 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'dimension-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Dimensions Scale (కొలతల సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.dimensionScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, dimensionScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="50"
                max="200"
                step="5"
                value={doc.boundaries.dimensionScale ?? 100}
                onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, dimensionScale: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[80, 100, 130, 160].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, dimensionScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.dimensionScale ?? 100) === v
                        ? 'bg-slate-900 text-white border-slate-900 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'road-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Road Scale (రోడ్డు వెడల్పు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.roadScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, roadScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="50"
                max="200"
                step="5"
                value={doc.boundaries.roadScale ?? 100}
                onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, roadScale: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[70, 100, 130, 160].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, roadScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.roadScale ?? 100) === v
                        ? 'bg-slate-900 text-white border-slate-900 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'badge-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Plot & House Badge Scale (ప్లాట్ & ఇంటి బ్యాడ్జ్ సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.plotTextScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, plotTextScale: 100, houseBadgeScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="40"
                max="250"
                step="5"
                value={doc.boundaries.plotTextScale ?? 100}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  onUpdateBoundaries({ ...doc.boundaries, plotTextScale: val, houseBadgeScale: val });
                }}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-700"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[60, 80, 100, 130, 160].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, plotTextScale: v, houseBadgeScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.plotTextScale ?? 100) === v
                        ? 'bg-rose-700 text-white border-rose-700 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeAdjustmentTab === 'matter-scale' || activeAdjustmentTab === 'all') && (
            <div className="flex flex-col justify-between gap-2 bg-[#F8FAFC] p-3 rounded-lg border border-slate-200/90">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700">
                  Document Matter Scale (షెడ్యూల్ & పార్టీల వివరాల సైజు):
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                    {doc.boundaries.textScale ?? 100}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, textScale: 100 })}
                    className="text-[10px] text-slate-600 hover:text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
                  >
                    Reset (100%)
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="50"
                max="150"
                step="2"
                value={doc.boundaries.textScale ?? 100}
                onChange={(e) => onUpdateBoundaries({ ...doc.boundaries, textScale: parseInt(e.target.value, 10) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
              />
              <div className="flex items-center justify-between text-[10px]">
                {[60, 75, 90, 100, 115, 130].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateBoundaries({ ...doc.boundaries, textScale: v })}
                    className={`px-2 py-0.5 rounded cursor-pointer border tabular-nums ${
                      (doc.boundaries.textScale ?? 100) === v
                        ? 'bg-slate-900 text-white border-slate-900 font-bold'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

        {/* Compact Action Controls Card (Below Sketch Options) */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="btn-preview-edit"
              onClick={onEdit}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-600" />
              Edit Plan
            </button>

            <button
              type="button"
              id="btn-toggle-telugu"
              onClick={() => setIsTelugu(!isTelugu)}
              className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[10.5px] leading-tight text-center font-bold rounded-lg border transition-all cursor-pointer ${
                isTelugu
                  ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                  : 'bg-white text-slate-800 border-slate-200/90 hover:bg-slate-50'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isTelugu ? 'text-white' : 'text-rose-700'}`} />
              <span>{isTelugu ? 'తెలుగు (Active)' : 'తెలుగులోకి మార్చు (Telugu)'}</span>
            </button>

            <button
              type="button"
              id="btn-preview-save"
              onClick={onSave}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer"
            >
              <FileCheck className="w-3.5 h-3.5 shrink-0 text-slate-600" />
              Save Plan
            </button>

            <button
              type="button"
              id="btn-preview-view-only"
              onClick={() => {
                const previewEl = document.getElementById('printable-plan-document');
                if (previewEl) {
                  previewEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer shadow-2xs"
            >
              <Eye className="w-3.5 h-3.5 text-rose-700" />
              Plan Preview
            </button>

            <button
              type="button"
              id="btn-preview-print"
              onClick={handlePrint}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold uppercase tracking-wider rounded-lg shadow-xs transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-rose-400" />
              Print Plan
            </button>

            <button
              type="button"
              id="btn-preview-new"
              onClick={onNewPlan}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-50/80 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/90 text-[11px] font-semibold rounded-lg transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              New Plan
            </button>
          </div>
        </div>

      {/* Validation warning banner if missing fields */}
      {validationIssues.length > 0 && (
        <div
          id="preview-validation-banner"
          className={`p-3 rounded-xl border flex items-start gap-2.5 ${
            hasErrors
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${hasErrors ? 'text-rose-700' : 'text-amber-700'}`} />
          <div className="flex-1 text-[11px]">
            <p className="font-bold">
              {hasErrors
                ? `Validation: ${errors.length} required field(s) missing.`
                : `Notices: ${warnings.length} advisory notice(s).`}
            </p>
            <ul className="mt-1 list-disc list-inside space-y-0.5 opacity-90">
              {validationIssues.map((issue, idx) => (
                <li key={idx} className={issue.severity === 'error' ? 'font-semibold' : ''}>
                  {issue.message}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onEdit}
              className="mt-2 px-2.5 py-1 bg-white border border-slate-300 text-slate-900 font-semibold text-[10.5px] rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer"
            >
              Fix In Form
            </button>
          </div>
        </div>
      )}
      </div>

      {/* ================= RIGHT SIDE: PLAN PREVIEW ONLY ================= */}
      {/* Container calibrated to standard A4 sheet proportion with Official Double-Line Border */}
      <div className="print-canvas-wrapper flex-1 min-w-0 w-full flex flex-col items-center overflow-x-auto bg-slate-200/55 rounded-2xl p-4 sm:p-6 border border-slate-300/60 shadow-inner print:bg-transparent print:p-0 print:border-0 print:rounded-none print:shadow-none print:block print:w-full print:max-w-none print:m-0 print:overflow-visible">
        <div
          ref={printContainerRef}
          id="printable-plan-document"
          translate="no"
          className="w-full max-w-[800px] bg-white text-black p-[3.5px] border-[3.5px] border-black shadow-[0_12px_32px_rgba(15,23,42,0.12)] print:shadow-none print:w-full print:max-w-none box-border relative mx-auto print:h-[calc(297mm-0.65in)] print:min-h-[calc(297mm-0.65in)] print:max-h-[calc(297mm-0.65in)]"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {/* Inner Line of Legal Double Border Frame */}
          <div className="plan-double-border-inner border border-black p-4 sm:p-5 print:p-2.5 flex flex-col justify-between h-full min-h-[1050px] print:min-h-full print:h-full box-border">
            {/* Top Deed Section & Map Box Flow (Automatically flows and adjusts upwards when text scale shrinks) */}
            <div className="flex flex-col gap-1.5 transition-all duration-200">
              {/* Top Deed Content */}
              <div className="space-y-1 transition-all duration-200">
                {/* 1. Header: PLAN FOR REGISTRATION */}
                <div className="text-center mb-0.5">
                  <h1 className="text-[17px] sm:text-[18px] font-bold text-black tracking-wider uppercase inline-block border-b-2 border-double border-black pb-[1px]">
                    {isTelugu ? 'రిజిస్ట్రేషన్ ప్లాన్' : 'PLAN FOR REGISTRATION'}
                  </h1>
                </div>

                {/* 2. Property Description Paragraph */}
                <p
                  id="doc-property-description"
                  className="text-justify text-black font-normal tracking-normal uppercase transition-all duration-150"
                  style={{
                    fontSize: `calc(13.5px * ${(doc.boundaries.textScale ?? 100) / 100})`,
                    lineHeight: Math.max(1.25, 1.45 * ((doc.boundaries.textScale ?? 100) / 100))
                  }}
                >
                  {details.isHouseLike ? (
                    <>
                      {details.isHouse ? (
                        <>
                          {isTelugu ? 'అన్నియు' : 'ALL THAT THE'} {isTelugu ? translateToTelugu(details.houseBuildingDesc) : details.houseBuildingDesc.toUpperCase()}
                          {details.houseBearingPart ? ` ${isTelugu ? translateToTelugu(details.houseBearingPart) : details.houseBearingPart.toUpperCase()}` : ''}
                        </>
                      ) : details.isPartOpenPlace ? (
                        <>
                          {isTelugu ? 'అన్నియు' : 'ALL THAT THE'} {isTelugu ? 'ఖాళీ స్థలము' : 'OPEN PLACE'}
                          {details.houseBearingPart ? ` ${isTelugu ? translateToTelugu(details.houseBearingPart) : details.houseBearingPart.toUpperCase()} ${isTelugu ? '(భాగము)' : '(PART)'}` : (isTelugu ? ' (భాగము)' : ' (PART)')}
                        </>
                      ) : (
                        <>
                          {isTelugu ? 'అన్నియు' : 'ALL THAT THE'} {isTelugu ? 'ఖాళీ స్థలము మరియు కూల్చివేయబడిన ఇల్లు' : 'OPEN PLACE TOGETHER WITH THE DISMANTLED HOUSE'}
                          {details.houseBearingPart ? ` ${isTelugu ? translateToTelugu(details.houseBearingPart) : details.houseBearingPart.toUpperCase()}` : ''}
                        </>
                      )}
                      {details.areaYards ? (
                        <>
                          , {isTelugu ? 'కలిగియున్న మొత్తం విస్తీర్ణం' : 'ADMEASURING A TOTAL AREA OF'} <strong>{details.areaYards}</strong> {isTelugu ? 'చదరపు గజాలు' : 'SQUARE YARDS'}
                          {details.areaMtrs ? (
                            <> {isTelugu ? 'అనగా' : 'EQUIVALENT TO'} <strong>{details.areaMtrs}</strong> {isTelugu ? 'చదరపు మీటర్లు' : 'SQUARE METERS'}</>
                          ) : null}
                        </>
                      ) : null}
                      {(details.isHouse || details.hasMultipleHouses) && details.plinthSqFt ? (
                        details.hasMultipleHouses && details.plinthBreakdown && details.plinthBreakdown.length > 1 ? (
                          <>
                            , {isTelugu ? 'కలిగియున్న ప్లింత్ ఏరియా' : 'HAVING PLINTH AREA OF'}{' '}
                            {details.plinthBreakdown.map((item, idx) => {
                              const isLast = idx === (details.plinthBreakdown?.length ?? 0) - 1;
                              const isSecondLast = idx === (details.plinthBreakdown?.length ?? 0) - 2;
                              const sep = isLast ? '' : (isSecondLast ? (isTelugu ? ' మరియు ' : ' AND ') : ', ');
                              return (
                                <span key={idx}>
                                  {isTelugu ? translateToTelugu(item.structureType) : item.structureType.toUpperCase()}: <strong>{item.plinthSqFt} {isTelugu ? 'చదరపు అడుగులు' : 'SQ.FT'}</strong>
                                  {sep}
                                </span>
                              );
                            })}{' '}
                            ({isTelugu ? 'మొత్తం ప్లింత్ ఏరియా' : 'TOTAL PLINTH AREA'}: <strong>{details.plinthSqFt} {isTelugu ? 'చదరపు అడుగులు' : 'SQ.FT'}</strong>)
                          </>
                        ) : (
                          <>, {isTelugu ? 'కలిగియున్న ప్లింత్ ఏరియా' : 'HAVING PLINTH AREA OF'} <strong>{details.plinthSqFt} {isTelugu ? 'చదరపు అడుగులు' : 'SQUARE FEETS'}</strong></>
                        )
                      ) : null}
                      {details.plotSurveyPart ? <>, {isTelugu ? translateToTelugu(details.plotSurveyPart) : details.plotSurveyPart.toUpperCase()}</> : null}
                      {details.locClean && (details.vilDisplay || details.vilClean) ? (
                        <>, {isTelugu ? 'నందు కలదు, ప్రాంతము' : 'SITUATED AT'} ‘<strong>{isTelugu ? translateToTelugu(details.locClean) : details.locClean.toUpperCase()}</strong>’ {isTelugu ? '' : 'LOCALITY OF'} <strong>{isTelugu ? (details.vilClean ? `${translateToTelugu(details.vilClean)} గ్రామము` : translateToTelugu(details.vilDisplay)) : (details.vilDisplay || details.vilClean).toUpperCase()}</strong></>
                      ) : details.locClean ? (
                        <>, {isTelugu ? 'నందు కలదు, ప్రాంతము' : 'SITUATED AT'} ‘<strong>{isTelugu ? translateToTelugu(details.locClean) : details.locClean.toUpperCase()}</strong>’</>
                      ) : (details.vilDisplay || details.vilClean) ? (
                        <>, {isTelugu ? 'నందు కలదు' : 'SITUATED AT'} <strong>{isTelugu ? (details.vilClean ? `${translateToTelugu(details.vilClean)} గ్రామము` : translateToTelugu(details.vilDisplay)) : (details.vilDisplay || details.vilClean).toUpperCase()}</strong></>
                      ) : null}
                      {details.mandalDisplay ? (
                        <>, <strong>{isTelugu ? `${translateToTelugu(details.mandalClean || details.mandalDisplay.replace(/\s*mandal/gi, ''))} మండలము` : details.mandalDisplay.toUpperCase()}</strong></>
                      ) : details.mandalClean ? (
                        <>, <strong>{isTelugu ? `${translateToTelugu(details.mandalClean.replace(/\s*mandal/gi, ''))} మండలము` : (details.mandalClean.toUpperCase().endsWith('MANDAL') ? details.mandalClean.toUpperCase() : `${details.mandalClean.toUpperCase()} MANDAL`)}</strong></>
                      ) : null}
                      {details.distClean ? (
                        <>, {isTelugu ? 'జిల్లా: ' : 'DISTRICT:'}<strong>{isTelugu ? translateToTelugu(details.distClean.replace(/\s*district/gi, '')) : details.distClean.toUpperCase()}</strong></>
                      ) : null}
                    </>
                  ) : details.isPlot ? (
                    <>
                      {isTelugu ? translateToTelugu(details.plotHeader) : details.plotHeader} {isTelugu ? 'కలిగియున్న మొత్తం విస్తీర్ణం' : 'ADMEASURING A TOTAL AREA OF'}{' '}
                      <strong>{details.areaYards}</strong> {isTelugu ? 'చదరపు గజాలు' : details.areaUnitsYards} {isTelugu ? 'అనగా' : 'EQUIVALENT TO'}{' '}
                      <strong>{details.areaMtrs}</strong> {isTelugu ? 'చదరపు మీటర్లు' : details.areaUnitsMtrs}
                      {details.surveyNo ? <>, {isTelugu ? 'సర్వే నెం.' : details.surveyPrefix} {details.surveyNo}</> : null}, {isTelugu ? 'నందు కలదు' : details.situatedPrefix}
                      {details.nearHNo ? (isTelugu ? ` ${translateToTelugu(details.nearHNo)}` : ` ${details.nearHNo}`) : ''} {isTelugu ? 'ప్రాంతము' : 'OF'} {isTelugu ? translateToTelugu(details.locality) : details.locality}
                      {details.village ? `, ${isTelugu ? translateToTelugu(details.village) : details.village}` : ''}, {isTelugu ? `${translateToTelugu(details.mandal.replace(/\s*mandal/gi, ''))} మండలము` : details.mandal}
                      {details.district ? `, ${isTelugu ? `జిల్లా: ${translateToTelugu(details.district.replace(/\s*district/gi, ''))}` : details.district}` : ''}.
                    </>
                  ) : (
                    <>
                      {isTelugu ? 'ఇది' : 'THE'} {isTelugu ? translateToTelugu(details.propType) : details.propType},{isTelugu ? translateToTelugu(details.houseDesc) : details.houseDesc} {isTelugu ? 'కలిగియున్న మొత్తం విస్తీర్ణం' : 'ADMEASURING A TOTAL AREA OF'}{' '}
                      <strong>{details.areaYards}</strong> {isTelugu ? 'చదరపు గజాలు' : details.areaUnitsYards} {isTelugu ? 'అనగా' : 'EQUIVALENT TO'}{' '}
                      <strong>{details.areaMtrs}</strong> {isTelugu ? 'చదరపు మీటర్లు' : details.areaUnitsMtrs}
                      {details.surveyNo ? <>, {isTelugu ? 'సర్వే నెం.' : details.surveyPrefix} {details.surveyNo}</> : null}, {isTelugu ? 'నందు కలదు' : details.situatedPrefix}
                      {details.nearHNo ? (isTelugu ? ` ${translateToTelugu(details.nearHNo)}` : ` ${details.nearHNo}`) : ''} {isTelugu ? 'ప్రాంతము' : 'OF'} {isTelugu ? translateToTelugu(details.locality) : details.locality}
                      {details.village ? `, ${isTelugu ? translateToTelugu(details.village) : details.village}` : ''}, {isTelugu ? `${translateToTelugu(details.mandal.replace(/\s*mandal/gi, ''))} మండలము` : details.mandal}
                      {details.district ? `, ${isTelugu ? `జిల్లా: ${translateToTelugu(details.district.replace(/\s*district/gi, ''))}` : details.district}` : ''}.
                    </>
                  )}
                </p>

                {/* 3. Executant Details */}
                <p
                  id="doc-executant-details"
                  className="whitespace-pre-wrap text-justify text-black font-normal uppercase tracking-normal transition-all duration-150"
                  style={{
                    fontSize: `calc(13.5px * ${(doc.boundaries.textScale ?? 100) / 100})`,
                    lineHeight: Math.max(1.25, 1.45 * ((doc.boundaries.textScale ?? 100) / 100))
                  }}
                >
                  <span className="font-bold underline decoration-1 underline-offset-2">
                    {isTelugu ? 'నిర్వహణకర్తలు:' : 'EXECUTANT/S:'}
                  </span>{' '}
                  {isTelugu ? translateToTelugu(executantText) : executantText}
                </p>

                {/* 4. Claimant Details */}
                <p
                  id="doc-claimant-details"
                  className="whitespace-pre-wrap text-justify text-black font-normal uppercase tracking-normal transition-all duration-150"
                  style={{
                    fontSize: `calc(13.5px * ${(doc.boundaries.textScale ?? 100) / 100})`,
                    lineHeight: Math.max(1.25, 1.45 * ((doc.boundaries.textScale ?? 100) / 100))
                  }}
                >
                  <span className="font-bold underline decoration-1 underline-offset-2">
                    {isTelugu ? 'హక్కుదారులు:' : 'CLAIMANT/S:'}
                  </span>{' '}
                  {isTelugu ? translateToTelugu(claimantText) : claimantText}
                </p>
              </div>

              {/* 4. Automatic Property Sketch (Map Box) - Automatically adjusts upwards when text scale shrinks */}
              <div id="sketch-map-box-container" className="relative z-10 overflow-visible pt-0.5 pb-1 transition-all duration-200 [&_svg]:border-0 [&_svg]:shadow-none [&_svg]:print:border-none [&_svg]:print:shadow-none [&_svg]:overflow-visible">
                <PropertySketch
                  property={doc.property}
                  boundaries={doc.boundaries}
                  isPrintMode={true}
                  isTelugu={isTelugu}
                />
              </div>
            </div>

            {/* 5. Bottom Section */}
            {/* Left Side: ☐ AREA UNDER REGN & WITNESSES | Right Side: EXECUTANT/S & CLAIMANT/S SIGN/S */}
            <div className="pt-4">
              <div className="grid grid-cols-2 gap-6 items-start">
                {/* Left Side */}
                <div className="space-y-4">
                  {/* Legend: Area under regn & House Structure */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-5 border border-black bg-transparent shrink-0" />
                      <span className="text-xs font-black text-black tracking-wider">
                        {isTelugu ? 'రిజిస్ట్రేషన్ కింద ఉన్న స్థలము' : 'AREA UNDER REGN.'}
                      </span>
                    </div>
                    {(doc.property.propertyType === 'House' || doc.property.house?.enabled) && (
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-5 border-2 border-black bg-white relative flex items-center justify-center shrink-0">
                          <div className="w-8 h-3.5 border border-dashed border-black bg-slate-100" />
                        </div>
                        <span className="text-xs font-black text-black tracking-wider">
                          {isTelugu ? 'నిర్మిత ఇల్లు / ప్లింత్ ఏరియా' : 'CONSTRUCTED HOUSE / PLINTH AREA'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Witnesses */}
                  <div className="pt-2">
                    <span className="text-xs font-black text-black tracking-wider block">
                      {isTelugu ? 'సాక్షులు:' : 'WITNESSES:'}
                    </span>
                    <div className="text-xs text-black space-y-12 font-bold pl-1" style={{ marginTop: '0.2in' }}>
                      <div>
                        <span>1. </span>
                      </div>
                      <div>
                        <span>2. </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Side: Signatures */}
                <div className="space-y-8 text-right">
                  {/* Executant Signature */}
                  <div>
                    <div className="h-10"></div>
                    <div className="border-t border-black pt-1.5 inline-block min-w-[200px] text-center">
                      <span className="text-xs font-extrabold text-black tracking-wider">
                        {isTelugu ? 'నిర్వహణకర్తల సంతకాలు' : 'EXECUTANT/S SIGN/S'}
                      </span>
                    </div>
                  </div>

                  {/* Claimant Signature */}
                  <div>
                    <div className="h-6"></div>
                    <div className="border-t border-black pt-1.5 inline-block min-w-[200px] text-center">
                      <span className="text-xs font-extrabold text-black tracking-wider">
                        {isTelugu ? 'హక్కుదారుల సంతకాలు' : 'CLAIMANT/S SIGN/S'}
                      </span>
                    </div>
                  </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
};
