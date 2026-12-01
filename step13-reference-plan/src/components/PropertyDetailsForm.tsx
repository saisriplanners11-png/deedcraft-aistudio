import { planDocumentInput } from '../../../plan-document-input';
import React, { useState } from 'react';
import { PropertyDetails, PropertyType, HouseDetails, BoundaryDimensions } from '../types';
import { calculateSqMtrs, parseDimensionToNumber, formatDimensionDisplay } from '../utils/dimensionUtils';
import { Calculator, Building, MapPin, Hash, Home, Ruler, Check, CheckSquare, Square, FileText, Sparkles, RefreshCw, Plus, Trash2, Layers, Upload, Loader2, Move, RotateCcw, ArrowLeft, ArrowUp, ArrowDown, ArrowRight } from 'lucide-react';
import { parseDocumentFile, hasExtractedPartyData } from '../services/sketchAiService';
import mammoth from 'mammoth';

interface PropertyDetailsFormProps {

  property: PropertyDetails;
  onChange: (updated: PropertyDetails) => void;
  onCalculateArea?: () => void;
  boundaries?: BoundaryDimensions;
  onUpdateBoundaries?: (updated: BoundaryDimensions) => void;
  onApplyExtractedData?: (extracted: any) => void;
}

const PROPERTY_TYPES: PropertyType[] = [
  'Open Plot',
  'House',
  'Open Place',
  'Demolished House',
  'Part Open Place',
  'Flat',
  'Commercial Building',
  'Agricultural Land',
  'Other',
];

const LOCALITY_SUGGESTIONS = [
  'Thukkaraopally/Ganeshnagar',
  'Gandhi Nagar',
  'Sri Sai Enclave',
  'Venkateshwara Colony',
  'Balaji Hills',
  'RTC Colony',
  'Teachers Colony',
  'Officers Colony',
  'Green Meadows',
];

const VILLAGE_SUGGESTIONS = [
  'Sircilla',
  'Kompally',
  'Gachibowli',
  'Miyapur',
  'Uppal',
  'Shamshabad',
  'Medchal',
  'Kukatpally',
  'Narsingi',
];

const MANDAL_SUGGESTIONS = [
  'Sircilla',
  'Quthbullapur',
  'Serilingampally',
  'Gandipet',
  'Ghatkesar',
  'Rajendranagar',
  'Medchal',
  'Hayathnagar',
];

const DISTRICT_SUGGESTIONS = [
  'Rajanna Sircilla',
  'Medchal-Malkajgiri',
  'Rangareddy',
  'Hyderabad',
  'Sangareddy',
  'Yadadri Bhuvanagiri',
  'Visakhapatnam',
  'Vijayawada',
];

const parseDimensionValue = (val: string | number | undefined, isMeters: boolean, fallback: number): number => {
  return parseDimensionToNumber(val, isMeters, fallback);
};

export const PropertyDetailsForm: React.FC<PropertyDetailsFormProps> = ({
  property,
  onChange,
  onCalculateArea,
  boundaries,
  onUpdateBoundaries,
  onApplyExtractedData,
}) => {
  const [autoAdjustFromSetbacks, setAutoAdjustFromSetbacks] = React.useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = React.useState(false);
  const [showCustomHouseDims, setShowCustomHouseDims] = React.useState<Record<number, boolean>>({});
  const [extractedInfo, setExtractedInfo] = React.useState<{
    houseNo?: string;
    plotNo?: string;
    surveyNo?: string;
    areaSqYards?: number | string;
    propertyType?: string;
    village?: string;
    executantsCount?: number;
    claimantsCount?: number;
    plinthAreaSqFt?: number | string;
    structureType?: string;
  } | null>(null);

  const documentRead = React.useRef<AbortController | null>(null);
  const applyDocument = React.useRef(onApplyExtractedData);
  applyDocument.current = onApplyExtractedData;
  React.useEffect(() => () => documentRead.current?.abort(), []);

  const handleDocumentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    documentRead.current?.abort();
    const controller = new AbortController();
    documentRead.current = controller;
    setIsUploadingDoc(true);
    try {
      const input = await planDocumentInput(file, controller.signal);
      const extracted = await parseDocumentFile(input, 'property', controller.signal);
      if (controller.signal.aborted) return;

      const rawExecs = extracted.executants || (Array.isArray(extracted.executant) ? extracted.executant : (extracted.executant ? [extracted.executant] : []));
      const rawClaims = extracted.claimants || (Array.isArray(extracted.claimant) ? extracted.claimant : (extracted.claimant ? [extracted.claimant] : []));
      const validExecCount = rawExecs.filter((e) => hasExtractedPartyData(e)).length;
      const validClaimCount = rawClaims.filter((c) => hasExtractedPartyData(c)).length;

      const extractedPlinth = extracted.house?.plinthAreaSqFt || (extracted.houses && extracted.houses.length > 0 ? extracted.houses.reduce((s, h) => s + (h.plinthAreaSqFt || 0), 0) : undefined);
      const extractedStruct = extracted.house?.structureType || extracted.house?.plinthPrefix || (extracted.houses && extracted.houses[0]?.structureType);

      setExtractedInfo({
        houseNo: extracted.houseNo || (extracted.nearHNo ? extracted.nearHNo.match(/([0-9]+[-/][0-9]+(?:[-/][a-zA-Z0-9]+)?)/)?.[1] : undefined),
        plotNo: extracted.plotNo,
        surveyNo: extracted.surveyNo,
        areaSqYards: extracted.areaSqYards,
        propertyType: extracted.propertyType,
        village: extracted.village,
        executantsCount: validExecCount,
        claimantsCount: validClaimCount,
        plinthAreaSqFt: extractedPlinth && extractedPlinth > 0 ? extractedPlinth : undefined,
        structureType: extractedStruct,
      });

      if (applyDocument.current) {
        applyDocument.current(extracted);
      } else {
        onChange({
          ...property,
          propertyType: (extracted.propertyType as any) || property.propertyType,
          areaSqYards: extracted.areaSqYards || property.areaSqYards,
          surveyNo: extracted.surveyNo || property.surveyNo,
          plotNo: extracted.plotNo || property.plotNo,
          houseNo: extracted.houseNo || property.houseNo,
          houseAuthority: extracted.houseAuthority || property.houseAuthority,
          locationTemplateType: (extracted.locationTemplateType as any) || property.locationTemplateType,
          nearHNo: extracted.nearHNo || property.nearHNo,
          village: extracted.village || property.village,
          mandal: extracted.mandal || property.mandal,
          district: extracted.district || property.district,
        });
      }
    } catch (err: any) {
      if (controller.signal.aborted) return;
      alert('డ్యాక్యుమెంట్ పార్సింగ్ విఫలమైంది: ' + (err.message || 'Error'));
    } finally {
      if (documentRead.current === controller) {
        documentRead.current = null;
        setIsUploadingDoc(false);
      }
      e.target.value = '';
    }
  };
  const isMeters = boundaries?.dimensionUnit === 'Metres';

  // Compute plot boundary spans
  const nPlot = boundaries ? parseDimensionValue(boundaries.northDim.raw || boundaries.northDim.normalized, isMeters, isMeters ? 12.19 : 40) : (isMeters ? 12.19 : 40);
  const sPlot = boundaries ? parseDimensionValue(boundaries.southDim.raw || boundaries.southDim.normalized, isMeters, isMeters ? 12.19 : 40) : (isMeters ? 12.19 : 40);
  const ePlot = boundaries ? parseDimensionValue(boundaries.eastDim.raw || boundaries.eastDim.normalized, isMeters, isMeters ? 18.28 : 60) : (isMeters ? 18.28 : 60);
  const wPlot = boundaries ? parseDimensionValue(boundaries.westDim.raw || boundaries.westDim.normalized, isMeters, isMeters ? 18.28 : 60) : (isMeters ? 18.28 : 60);
  const avgPlotW = Math.round(((nPlot + sPlot) / 2) * 100) / 100;
  const avgPlotL = Math.round(((ePlot + wPlot) / 2) * 100) / 100;

  const formatDimensionStr = (val: number): string => {
    if (!val || val <= 0) return isMeters ? "0" : "0'-0\"";
    if (isMeters) {
      return val.toString();
    }
    return formatDimensionDisplay({ normalized: val, unit: 'Feet', raw: '' }, 'Feet');
  };
  const handleAreaChange = (val: string) => {
    if (val === '') {
      onChange({
        ...property,
        areaSqYards: '',
        areaSqMtrs: '',
      });
      return;
    }
    const num = parseFloat(val);
    if (!isNaN(num)) {
      onChange({
        ...property,
        areaSqYards: num,
        areaSqMtrs: calculateSqMtrs(num),
      });
    }
  };

  const handleManualCalculate = () => {
    if (property.areaSqYards !== '') {
      const calculated = calculateSqMtrs(property.areaSqYards);
      onChange({
        ...property,
        areaSqMtrs: calculated,
      });
    }
    if (onCalculateArea) onCalculateArea();
  };

  const handlePropertyTypeChange = (newType: PropertyType) => {
    if (newType === 'House') {
      // Initialize house configuration with user's requested model
      const defaultHouse: HouseDetails = {
        enabled: true,
        widthFeet: 28,
        lengthFeet: 41.85,
        widthRaw: "28'-0\"",
        lengthRaw: "41'-10\"",
        northDimRaw: "28'-0\"",
        southDimRaw: "28'-0\"",
        eastDimRaw: "41'-10\"",
        westDimRaw: "41'-10\"",
        northDimFeet: 28,
        southDimFeet: 28,
        eastDimFeet: 41.85,
        westDimFeet: 41.85,
        structureType: 'R.C.C. Building',
        roofType: 'R.C.C. Slab',
        plinthPrefix: 'R.C.C.',
        plinthAreaSqFt: 1172.00,
        plinthAreaSqYds: 130.22,
        showMeasurements: true,
        showSetbacks: true,
        setbackNorth: "12'-0\"",
        setbackSouth: "12'-0\"",
        setbackEast: "8'-0\"",
        setbackWest: "8'-0\"",
        houseAuthority: 'Municipal Council House No.',
      };

      // Model values requested by user:
      // Area: 572.00 sq.yards (478.24 sq.meters)
      // Bearing Municipal Council House No.6-5-48/2
      // Plinth Area of R.C.C.:1172.00 square feets
      // Plot No.20 and Survey No.508/B
      // Locality: Vidyanagar/ Renukanagar
      // Village: Sircilla, District: Rajanna Sircilla
      const currentHNo = property.houseNo?.trim() || '';
      const currentPNo = property.plotNo?.trim() || '20';
      const currentSNo = property.surveyNo?.trim() || '508/B';
      const currentLoc = property.locality?.trim() || 'Vidyanagar/ Renukanagar';
      const currentVil = property.village?.trim() || 'Sircilla';
      const currentMandal = property.mandal?.trim() || 'Sircilla';
      const currentDist = property.district?.trim() || 'Rajanna Sircilla';
      const currentAuthority = property.houseAuthority || '';

      onChange({
        ...property,
        propertyType: newType,
        areaSqYards: 572.00,
        areaSqMtrs: 478.24,
        surveyNo: currentSNo,
        plotNo: currentPNo,
        houseNo: currentHNo,
        houseAuthority: currentAuthority,
        locality: currentLoc,
        village: currentVil,
        mandal: currentMandal,
        district: currentDist,
        house: defaultHouse,
        locationTemplateType: 'bearing_and_plot',
        nearHNo: `bearing ${currentAuthority}${currentHNo}`,
      });
    } else if (newType === 'Part Open Place' || newType === 'Demolished House') {
      const currentHNo = property.houseNo?.trim() || '';
      const currentPNo = property.plotNo?.trim() || '20';
      const currentSNo = property.surveyNo?.trim() || '508/B';
      const currentLoc = property.locality?.trim() || 'Vidyanagar/ Renukanagar';
      const currentVil = property.village?.trim() || 'Sircilla';
      const currentMandal = property.mandal?.trim() || 'Sircilla';
      const currentDist = property.district?.trim() || 'Rajanna Sircilla';
      const currentAuthority = property.houseAuthority || 'Municipal Council House No.';
      const formatted = computeBearingLocationString(newType, currentHNo, currentPNo, currentAuthority);

      onChange({
        ...property,
        propertyType: newType,
        surveyNo: currentSNo,
        plotNo: currentPNo,
        houseNo: currentHNo,
        houseAuthority: currentAuthority,
        locality: currentLoc,
        village: currentVil,
        mandal: currentMandal,
        district: currentDist,
        locationTemplateType: 'bearing_and_plot',
        nearHNo: formatted,
        house: {
          ...(property.house || {}),
          enabled: false,
        },
      });
    } else if (
      newType === 'Plot' ||
      newType === 'Open Plot' ||
      newType === 'Open Place'
    ) {
      let currentHNo = property.houseNo || '';
      if (!currentHNo && property.nearHNo) {
        const clean = property.nearHNo
          .replace(/^(NEAR\/ADJACENT|NEAR|ADJACENT|OPP\.?|BESIDE|BEARING|H\.NO\.?|\s)+/gi, '')
          .split(/AND\s+PLOT/i)[0]
          .trim();
        if (clean && clean !== '_______') {
          currentHNo = clean;
        }
      }
      const hDisplay = currentHNo.trim() ? currentHNo.trim() : '_______';
      const templateNearHNo = `NEAR/ADJACENT H.NO.${hDisplay}`;

      onChange({
        ...property,
        propertyType: newType,
        locationTemplateType: 'near_adjacent_hno',
        houseNo: currentHNo,
        nearHNo: templateNearHNo,
        house: {
          ...(property.house || {}),
          enabled: false,
        },
      });
    } else {
      onChange({
        ...property,
        propertyType: newType,
      });
    }
  };

  const isHouseLikeType =
    property.propertyType === 'House' ||
    property.propertyType === 'Part Open Place' ||
    property.propertyType === 'Demolished House';

  const isPlotType =
    property.propertyType === 'Plot' ||
    property.propertyType === 'Open Plot' ||
    property.propertyType === 'Open Place';

  const computeBearingLocationString = (
    pType: PropertyType,
    hNo: string,
    pNo: string,
    auth: string
  ): string => {
    const rawH = (hNo || '').trim();
    const cleanH = rawH.startsWith('.') ? rawH.substring(1).trim() : rawH;
    const cleanP = (pNo || '').trim();
    const cleanAuth = (auth || 'Municipal Council House No.').trim();

    if (!cleanH && !cleanP) return '';

    const authPrefix = cleanAuth.toLowerCase().startsWith('bearing ') ? cleanAuth : `bearing ${cleanAuth}`;
    const houseStr = cleanH ? (authPrefix.endsWith('.') ? `${authPrefix}${cleanH}` : `${authPrefix}.${cleanH}`) : '';
    if (cleanH && cleanP) {
      return `${houseStr} and in plot no.${cleanP}`;
    } else if (houseStr) {
      return houseStr;
    } else if (cleanP) {
      return `in plot no.${cleanP}`;
    }
    return '';
  };

  const handleUpdatePlotTemplate = (
    tmpl: 'near_adjacent_hno' | 'near_hno' | 'adjacent_hno' | 'opp_hno' | 'beside_hno' | 'part_open_place_hno' | 'demolished_house_hno',
    hVal?: string
  ) => {
    const rawH = hVal !== undefined ? hVal : (property.houseNo || '');
    const clean = rawH.replace(/^(NEAR\/ADJACENT|NEAR|ADJACENT|OPP\.?|BESIDE|BEARING|H\.NO\.?|సమీపమున|ఆనుకొని|ఎదురుగా|ఇంటి\s*నం\.?|\s)+/gi, '').trim();
    const hDisplay = clean ? clean : '_______';
    let formatted = '';

    if (tmpl === 'near_adjacent_hno') {
      formatted = `NEAR/ADJACENT H.NO.${hDisplay}`;
    } else if (tmpl === 'near_hno') {
      formatted = `NEAR H.NO.${hDisplay}`;
    } else if (tmpl === 'adjacent_hno') {
      formatted = `ADJACENT H.NO.${hDisplay}`;
    } else if (tmpl === 'opp_hno') {
      formatted = `OPP. H.NO.${hDisplay}`;
    } else if (tmpl === 'beside_hno') {
      formatted = `BESIDE H.NO.${hDisplay}`;
    } else if (tmpl === 'part_open_place_hno') {
      formatted = `bearing H.No.${hDisplay}`;
    } else if (tmpl === 'demolished_house_hno') {
      formatted = `bearing H.No.${hDisplay}`;
    } else {
      formatted = `NEAR H.NO.${hDisplay}`;
    }

    onChange({
      ...property,
      locationTemplateType: tmpl,
      houseNo: clean,
      nearHNo: formatted,
    });
  };

  const handlePlotHNoChange = (val: string) => {
    const clean = val.replace(/^(NEAR\/ADJACENT|NEAR|ADJACENT|OPP\.?|BESIDE|BEARING|H\.NO\.?|సమీపమున|ఆనుకొని|ఎదురుగా|ఇంటి\s*నం\.?|\s)+/gi, '').trim();
    const tmpl = property.locationTemplateType || 'near_adjacent_hno';
    const hDisplay = clean ? clean : (val.trim() ? val.trim() : '_______');
    let formatted = '';

    if (tmpl === 'near_adjacent_hno') {
      formatted = `NEAR/ADJACENT H.NO.${hDisplay}`;
    } else if (tmpl === 'near_hno') {
      formatted = `NEAR H.NO.${hDisplay}`;
    } else if (tmpl === 'adjacent_hno') {
      formatted = `ADJACENT H.NO.${hDisplay}`;
    } else if (tmpl === 'opp_hno') {
      formatted = `OPP. H.NO.${hDisplay}`;
    } else if (tmpl === 'beside_hno') {
      formatted = `BESIDE H.NO.${hDisplay}`;
    } else if (tmpl === 'part_open_place_hno') {
      formatted = `bearing H.No.${hDisplay} (PART)`;
    } else if (tmpl === 'demolished_house_hno') {
      formatted = `bearing dismantled house H.No.${hDisplay}`;
    } else {
      formatted = `NEAR H.NO.${hDisplay}`;
    }

    onChange({
      ...property,
      houseNo: val,
      nearHNo: formatted,
    });
  };

  const handleHouseNoChange = (val: string) => {
    if (isHouseLikeType) {
      const auth = property.houseAuthority || 'Municipal Council House No.';
      const pNo = property.plotNo || '';
      const formatted = computeBearingLocationString(property.propertyType, val, pNo, auth);
      onChange({
        ...property,
        houseNo: val,
        locationTemplateType: 'bearing_and_plot',
        nearHNo: formatted,
      });
      return;
    }

    onChange({
      ...property,
      houseNo: val,
      nearHNo: val ? (val.toUpperCase().startsWith('NEAR') ? val : `NEAR H.NO. ${val}`) : '',
    });
  };

  const handlePlotNoChange = (val: string) => {
    if (isHouseLikeType) {
      const auth = property.houseAuthority || 'Municipal Council House No.';
      const hNo = property.houseNo || '';
      const formatted = computeBearingLocationString(property.propertyType, hNo, val, auth);
      onChange({
        ...property,
        plotNo: val,
        locationTemplateType: 'bearing_and_plot',
        nearHNo: formatted,
      });
      return;
    }

    onChange({
      ...property,
      plotNo: val,
    });
  };

  const handleSurveyNoChange = (val: string) => {
    onChange({
      ...property,
      surveyNo: val,
    });
  };

  const getHousesList = (): HouseDetails[] => {
    if (property.houses && property.houses.length > 0) {
      return property.houses;
    }
    if (property.house) {
      return [property.house];
    }
    return [{
      id: 'house-1',
      name: '',
      position: 'center',
      enabled: false,
      widthFeet: 28,
      lengthFeet: 41.85,
      widthRaw: "28'-0\"",
      lengthRaw: "41'-10\"",
      northDimRaw: "28'-0\"",
      southDimRaw: "28'-0\"",
      eastDimRaw: "41'-10\"",
      westDimRaw: "41'-10\"",
      northDimFeet: 28,
      southDimFeet: 28,
      eastDimFeet: 41.85,
      westDimFeet: 41.85,
      structureType: 'R.C.C. Building',
      roofType: 'R.C.C. Slab',
      plinthPrefix: 'R.C.C.',
      plinthAreaSqFt: 1172.00,
      plinthAreaSqYds: 130.22,
      showMeasurements: true,
      showSetbacks: true,
      setbackNorth: "12'-0\"",
      setbackSouth: "12'-0\"",
      setbackEast: "8'-0\"",
      setbackWest: "8'-0\"",
      houseAuthority: 'Municipal Council House No.',
    }];
  };

  const handleHouseItemUpdate = (index: number, patch: Partial<HouseDetails>) => {
    const list = [...getHousesList()];
    const current = list[index] || {
      id: `house-${index + 1}`,
      name: '',
      position: index === 0 ? 'center' : (index === 1 ? 'east' : 'west'),
      enabled: true,
      widthFeet: 24,
      lengthFeet: 36,
      widthRaw: "24'-0\"",
      lengthRaw: "36'-0\"",
      northDimRaw: "24'-0\"",
      southDimRaw: "24'-0\"",
      eastDimRaw: "36'-0\"",
      westDimRaw: "36'-0\"",
      northDimFeet: 24,
      southDimFeet: 24,
      eastDimFeet: 36,
      westDimFeet: 36,
      structureType: 'R.C.C. Building',
      roofType: 'R.C.C. Slab',
      plinthAreaSqFt: 864,
      plinthAreaSqYds: 96,
      showMeasurements: true,
      showSetbacks: true,
      setbackNorth: "12'-0\"",
      setbackSouth: "12'-0\"",
      setbackEast: "8'-0\"",
      setbackWest: "8'-0\"",
    };

    const updated: HouseDetails = { ...current, ...patch };

    // When location / position is selected, synchronize setbacks to match the new position
    if (patch.position && patch.position !== 'custom') {
      const pos = patch.position;
      const hW = updated.widthFeet || (isMeters ? 7.32 : 24);
      const hL = updated.lengthFeet || (isMeters ? 10.97 : 36);
      const remW = Math.max(0, avgPlotW - hW);
      const remL = Math.max(0, avgPlotL - hL);

      let sbW = remW / 2;
      let sbE = remW / 2;
      let sbN = remL / 2;
      let sbS = remL / 2;

      const tightMargin = isMeters ? 0.91 : 3; // 3 feet default boundary clearance

      if (pos === 'north-west') {
        sbW = tightMargin;
        sbE = Math.max(0, remW - sbW);
        sbN = tightMargin;
        sbS = Math.max(0, remL - sbN);
      } else if (pos === 'north-east') {
        sbE = tightMargin;
        sbW = Math.max(0, remW - sbE);
        sbN = tightMargin;
        sbS = Math.max(0, remL - sbN);
      } else if (pos === 'south-west') {
        sbW = tightMargin;
        sbE = Math.max(0, remW - sbW);
        sbS = tightMargin;
        sbN = Math.max(0, remL - sbS);
      } else if (pos === 'south-east') {
        sbE = tightMargin;
        sbW = Math.max(0, remW - sbE);
        sbS = tightMargin;
        sbN = Math.max(0, remL - sbS);
      } else if (pos === 'west') {
        sbW = tightMargin;
        sbE = Math.max(0, remW - sbW);
        sbN = remL / 2;
        sbS = remL / 2;
      } else if (pos === 'east') {
        sbE = tightMargin;
        sbW = Math.max(0, remW - sbE);
        sbN = remL / 2;
        sbS = remL / 2;
      } else if (pos === 'north') {
        sbN = tightMargin;
        sbS = Math.max(0, remL - sbN);
        sbW = remW / 2;
        sbE = remW / 2;
      } else if (pos === 'south') {
        sbS = tightMargin;
        sbN = Math.max(0, remL - sbS);
        sbW = remW / 2;
        sbE = remW / 2;
      } else if (pos === 'center') {
        sbW = remW / 2;
        sbE = remW / 2;
        sbN = remL / 2;
        sbS = remL / 2;
      }

      updated.setbackWest = formatDimensionStr(Math.round(sbW * 10) / 10);
      updated.setbackEast = formatDimensionStr(Math.round(sbE * 10) / 10);
      updated.setbackNorth = formatDimensionStr(Math.round(sbN * 10) / 10);
      updated.setbackSouth = formatDimensionStr(Math.round(sbS * 10) / 10);
    }
    if (autoAdjustFromSetbacks) {
      if ('setbackWest' in patch || 'setbackEast' in patch) {
        const sbW = parseDimensionValue(updated.setbackWest, isMeters, 0);
        const sbE = parseDimensionValue(updated.setbackEast, isMeters, 0);
        const newW = Math.max(isMeters ? 1.83 : 6, Math.round((avgPlotW - sbW - sbE) * 100) / 100);
        const wStr = formatDimensionStr(newW);
        updated.widthFeet = newW;
        updated.widthRaw = wStr;
        updated.northDimFeet = newW;
        updated.southDimFeet = newW;
        updated.northDimRaw = wStr;
        updated.southDimRaw = wStr;
      }
      if ('setbackNorth' in patch || 'setbackSouth' in patch) {
        const sbN = parseDimensionValue(updated.setbackNorth, isMeters, 0);
        const sbS = parseDimensionValue(updated.setbackSouth, isMeters, 0);
        const newL = Math.max(isMeters ? 1.83 : 6, Math.round((avgPlotL - sbN - sbS) * 100) / 100);
        const lStr = formatDimensionStr(newL);
        updated.lengthFeet = newL;
        updated.lengthRaw = lStr;
        updated.eastDimFeet = newL;
        updated.westDimFeet = newL;
        updated.eastDimRaw = lStr;
        updated.westDimRaw = lStr;
      }
    }

    // Recompute average width/length and plinth area if any directional side or width/length changed
    if (
      'northDimRaw' in patch ||
      'southDimRaw' in patch ||
      'eastDimRaw' in patch ||
      'westDimRaw' in patch ||
      'widthRaw' in patch ||
      'lengthRaw' in patch ||
      'widthFeet' in patch ||
      'lengthFeet' in patch
    ) {
      const defW = isMeters ? 7.32 : 24;
      const defL = isMeters ? 10.97 : 36;
      const baseW = parseDimensionValue(updated.widthRaw || updated.widthFeet, isMeters, defW);
      const baseL = parseDimensionValue(updated.lengthRaw || updated.lengthFeet, isMeters, defL);

      const nVal = ('northDimRaw' in patch || updated.northDimRaw !== undefined)
        ? parseDimensionValue(updated.northDimRaw, isMeters, baseW)
        : baseW;
      const sVal = ('southDimRaw' in patch || updated.southDimRaw !== undefined)
        ? parseDimensionValue(updated.southDimRaw, isMeters, baseW)
        : baseW;
      const eVal = ('eastDimRaw' in patch || updated.eastDimRaw !== undefined)
        ? parseDimensionValue(updated.eastDimRaw, isMeters, baseL)
        : baseL;
      const wVal = ('westDimRaw' in patch || updated.westDimRaw !== undefined)
        ? parseDimensionValue(updated.westDimRaw, isMeters, baseL)
        : baseL;

      const avgW = (nVal + sVal) / 2;
      const avgL = (eVal + wVal) / 2;

      updated.northDimFeet = Math.round(nVal * 1000) / 1000;
      updated.southDimFeet = Math.round(sVal * 1000) / 1000;
      updated.eastDimFeet = Math.round(eVal * 1000) / 1000;
      updated.westDimFeet = Math.round(wVal * 1000) / 1000;

      updated.widthFeet = Math.round(avgW * 1000) / 1000;
      updated.lengthFeet = Math.round(avgL * 1000) / 1000;

      if ('northDimRaw' in patch || 'southDimRaw' in patch) {
        updated.widthRaw = Math.abs(nVal - sVal) < 0.001 && updated.northDimRaw?.trim()
          ? updated.northDimRaw.trim()
          : formatDimensionStr(updated.widthFeet);
      }
      if ('eastDimRaw' in patch || 'westDimRaw' in patch) {
        updated.lengthRaw = Math.abs(eVal - wVal) < 0.001 && updated.eastDimRaw?.trim()
          ? updated.eastDimRaw.trim()
          : formatDimensionStr(updated.lengthFeet);
      }

      const area = Math.round(avgW * avgL * 100) / 100;
      if (isMeters) {
        updated.plinthAreaSqMtrs = area;
        updated.plinthAreaSqFt = Math.round(area / 0.092903 * 100) / 100;
        updated.plinthAreaSqYds = Math.round(area * 1.19599 * 100) / 100;
      } else {
        updated.plinthAreaSqFt = area;
        updated.plinthAreaSqMtrs = Math.round(area * 0.092903 * 100) / 100;
        updated.plinthAreaSqYds = Math.round((area / 9) * 100) / 100;
      }
    }

    list[index] = updated;

    onChange({
      ...property,
      house: list[0],
      houses: list,
    });
  };

  const handleHouseUpdate = (patch: Partial<HouseDetails>) => {
    handleHouseItemUpdate(0, patch);
  };

  const handleAddHouse = () => {
    const list = [...getHousesList()];
    const newIdx = list.length;
    const defaultPositions: Array<HouseDetails['position']> = [
      'center', 'east', 'west', 'north', 'south', 'north-west', 'north-east', 'south-west', 'south-east'
    ];
    const newPos = defaultPositions[newIdx] || 'custom';

    const defaultHouseW = Math.max(isMeters ? 3 : 10, Math.round(avgPlotW * 0.36));
    const defaultHouseL = Math.max(isMeters ? 3.6 : 12, Math.round(avgPlotL * 0.38));
    const wRaw = isMeters ? `${defaultHouseW}` : `${defaultHouseW}'-0"`;
    const lRaw = isMeters ? `${defaultHouseL}` : `${defaultHouseL}'-0"`;
    const area = defaultHouseW * defaultHouseL;

    const newHouse: HouseDetails = {
      id: `house-${Date.now()}`,
      name: '',
      position: newPos,
      enabled: true,
      widthFeet: defaultHouseW,
      lengthFeet: defaultHouseL,
      widthRaw: wRaw,
      lengthRaw: lRaw,
      northDimRaw: wRaw,
      southDimRaw: wRaw,
      eastDimRaw: lRaw,
      westDimRaw: lRaw,
      northDimFeet: defaultHouseW,
      southDimFeet: defaultHouseW,
      eastDimFeet: defaultHouseL,
      westDimFeet: defaultHouseL,
      structureType: 'R.C.C. Building',
      roofType: 'R.C.C. Slab',
      plinthPrefix: 'R.C.C.',
      plinthAreaSqFt: isMeters ? Math.round(area / 0.092903 * 100) / 100 : area,
      plinthAreaSqYds: isMeters ? Math.round(area * 1.19599 * 100) / 100 : Math.round((area / 9) * 100) / 100,
      showMeasurements: true,
      showSetbacks: false,
      setbackNorth: isMeters ? "2.00" : "6'-0\"",
      setbackSouth: isMeters ? "2.00" : "6'-0\"",
      setbackEast: isMeters ? "1.50" : "5'-0\"",
      setbackWest: isMeters ? "1.50" : "5'-0\"",
    };

    list.push(newHouse);
    onChange({
      ...property,
      house: list[0],
      houses: list,
    });
  };

  const handleRemoveHouse = (index: number) => {
    const list = [...getHousesList()];
    if (list.length <= 1) {
      list[0] = { ...list[0], enabled: false };
      onChange({
        ...property,
        house: list[0],
        houses: list,
      });
      return;
    }
    list.splice(index, 1);
    onChange({
      ...property,
      house: list[0],
      houses: list,
    });
  };

  const handleAutoCalcHouseFromSetbacks = (index: number = 0) => {
    const list = getHousesList();
    const current = list[index] || property.house || {};
    const sbN = parseDimensionValue(current.setbackNorth, isMeters, isMeters ? 3.66 : 12);
    const sbS = parseDimensionValue(current.setbackSouth, isMeters, isMeters ? 3.66 : 12);
    const sbW = parseDimensionValue(current.setbackWest, isMeters, isMeters ? 2.44 : 8);
    const sbE = parseDimensionValue(current.setbackEast, isMeters, isMeters ? 2.44 : 8);

    const calcW = Math.max(isMeters ? 1.83 : 6, Math.round((avgPlotW - sbW - sbE) * 100) / 100);
    const calcL = Math.max(isMeters ? 1.83 : 6, Math.round((avgPlotL - sbN - sbS) * 100) / 100);
    const area = Math.round(calcW * calcL * 100) / 100;

    let plinthAreaSqFt, plinthAreaSqMtrs, plinthAreaSqYds;
    if (isMeters) {
      plinthAreaSqMtrs = area;
      plinthAreaSqFt = Math.round(area / 0.092903 * 100) / 100;
      plinthAreaSqYds = Math.round(area * 1.19599 * 100) / 100;
    } else {
      plinthAreaSqFt = area;
      plinthAreaSqMtrs = Math.round(area * 0.092903 * 100) / 100;
      plinthAreaSqYds = Math.round((area / 9) * 100) / 100;
    }

    const wStr = formatDimensionStr(calcW);
    const lStr = formatDimensionStr(calcL);
    handleHouseItemUpdate(index, {
      widthFeet: calcW,
      widthRaw: wStr,
      lengthFeet: calcL,
      lengthRaw: lStr,
      northDimRaw: wStr,
      southDimRaw: wStr,
      eastDimRaw: lStr,
      westDimRaw: lStr,
      northDimFeet: calcW,
      southDimFeet: calcW,
      eastDimFeet: calcL,
      westDimFeet: calcL,
      plinthAreaSqFt,
      plinthAreaSqMtrs,
      plinthAreaSqYds,
    });
  };

  const handleAutoBalanceSetbacks = (index: number = 0) => {
    const list = getHousesList();
    const current = list[index] || property.house || {};
    const w = parseDimensionValue(current.widthRaw || current.widthFeet, isMeters, isMeters ? 7.32 : 24);
    const l = parseDimensionValue(current.lengthRaw || current.lengthFeet, isMeters, isMeters ? 10.97 : 36);

    const remW = Math.max(0, avgPlotW - w);
    const remL = Math.max(0, avgPlotL - l);

    const sideW = Math.round((remW / 2) * 100) / 100;
    const sideL = Math.round((remL / 2) * 100) / 100;

    handleHouseItemUpdate(index, {
      setbackWest: formatDimensionStr(sideW),
      setbackEast: formatDimensionStr(sideW),
      setbackNorth: formatDimensionStr(sideL),
      setbackSouth: formatDimensionStr(sideL),
    });
  };

  const currentHouses = getHousesList();
  const activeHousesList = currentHouses.filter(h => h.enabled !== false);
  const isHouseActive = property.propertyType === 'House' || activeHousesList.length > 0;

  return (
    <div id="section-property-details" className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-900 text-white rounded-lg">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">1. Property Details</h2>
            <p className="text-xs text-slate-500">Core property classification, measurements, and location hierarchy</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Property Type */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Property Type <span className="text-rose-600">*</span>
          </label>
          <select
            id="input-property-type"
            value={property.propertyType}
            onChange={(e) => handlePropertyTypeChange(e.target.value as PropertyType)}
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 transition-all font-medium text-slate-800"
          >
            {PROPERTY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          {property.propertyType === 'Other' && (
            <input
              type="text"
              id="input-custom-property-type"
              placeholder="Specify custom type (e.g. Commercial Shed)"
              value={property.customPropertyType || ''}
              onChange={(e) =>
                onChange({
                  ...property,
                  customPropertyType: e.target.value,
                })
              }
              className="mt-2 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none"
            />
          )}
        </div>

        {/* Upload Deed / Document (Word, DOCX, DOC, PDF, Images) for Auto-Fill */}
        <div className="space-y-2 md:col-span-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="block text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-rose-700" />
              Upload Deed / Property Document (Word, DOCX, PDF, Scan Images) for Auto-Fill
            </label>
            <span className="text-[10px] bg-white text-slate-700 font-semibold px-2 py-0.5 rounded-md border border-slate-200">
              AI Auto-Fill Engine
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-dashed border-slate-300 hover:border-rose-700/60 rounded-lg cursor-pointer hover:bg-rose-50/30 transition-all text-xs font-semibold text-slate-700 ${isUploadingDoc ? 'opacity-70 pointer-events-none' : ''}`}>
              {isUploadingDoc ? (
                <>
                  <Loader2 className="w-4 h-4 text-rose-700 animate-spin" />
                  <span>Analyzing Document & Extracting House No, Boundaries & Measurements...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-rose-700" />
                  <span>Choose Word (.doc, .docx), PDF, or Deed Image to Auto-Fill Plan</span>
                </>
              )}
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.rtf,image/jpeg,image/png,image/webp,image/*"
                onChange={handleDocumentFileUpload}
                className="hidden"
                disabled={isUploadingDoc}
              />
            </label>
          </div>

          {extractedInfo && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-emerald-900 shadow-2xs">
              <span className="font-bold text-emerald-800 flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-600" /> డాక్యుమెంట్ నుండి సంగ్రహించబడింది:
              </span>
              {extractedInfo.houseNo && (
                <span className="bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded font-mono font-bold text-emerald-950">
                  🏠 H.No: {extractedInfo.houseNo}
                </span>
              )}
              {extractedInfo.plinthAreaSqFt && (
                <span className="bg-amber-100 border border-amber-300 px-2 py-0.5 rounded font-mono font-black text-amber-950">
                  🏛️ Plinth: {extractedInfo.plinthAreaSqFt} Sq.Ft {extractedInfo.structureType ? `(${extractedInfo.structureType})` : ''}
                </span>
              )}
              {extractedInfo.plotNo && (
                <span className="bg-white border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                  Plot: {extractedInfo.plotNo}
                </span>
              )}
              {extractedInfo.surveyNo && (
                <span className="bg-white border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                  Sy No: {extractedInfo.surveyNo}
                </span>
              )}
              {extractedInfo.areaSqYards && (
                <span className="bg-white border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                  Area: {extractedInfo.areaSqYards} Sq.Yds
                </span>
              )}
              {extractedInfo.propertyType && (
                <span className="bg-white border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                  Type: {extractedInfo.propertyType}
                </span>
              )}
              {extractedInfo.village && (
                <span className="bg-white border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                  Village: {extractedInfo.village}
                </span>
              )}
              {typeof extractedInfo.executantsCount === 'number' && extractedInfo.executantsCount > 0 && (
                <span className="bg-indigo-100 border border-indigo-200 text-indigo-900 px-1.5 py-0.5 rounded font-semibold">
                  👥 {extractedInfo.executantsCount} Executant{extractedInfo.executantsCount > 1 ? 's' : ''} (2A)
                </span>
              )}
              {typeof extractedInfo.claimantsCount === 'number' && extractedInfo.claimantsCount > 0 && (
                <span className="bg-teal-100 border border-teal-200 text-teal-900 px-1.5 py-0.5 rounded font-semibold">
                  👥 {extractedInfo.claimantsCount} Claimant{extractedInfo.claimantsCount > 1 ? 's' : ''} (2B)
                </span>
              )}
            </div>
          )}

          <p className="text-[10px] text-slate-500">
            Upload any sale deed, partition deed, gift deed, municipal tax receipt, or layout document. AI will accurately read House Number (H.No), Survey No, Plot No, Dimensions, Area, Boundaries & fill all templates.
          </p>
        </div>

        {/* Total Area Sq.Yards */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Total Area (Sq.Yards) <span className="text-rose-600">*</span>
            </label>
            <span className="text-[11px] text-slate-400 font-mono">User input</span>
          </div>
          <input
            id="input-area-sq-yards"
            type="number"
            min="0"
            step="0.01"
            placeholder="e.g. 200 or 166.66"
            value={property.areaSqYards}
            onChange={(e) => handleAreaChange(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 font-mono font-semibold text-slate-900"
          />
        </div>

        {/* Total Area Sq.Mtrs (Auto + Calculate Area button) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Total Area (Sq.Mtrs) <span className="text-emerald-700 font-mono text-[10px]">(Auto)</span>
            </label>
            <button
              type="button"
              id="btn-calculate-area"
              onClick={handleManualCalculate}
              title="Calculate / display Sq.Mtrs from Sq.Yards (factor 0.836127)"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer"
            >
              <Calculator className="w-3 h-3" />
              Calculate Area
            </button>
          </div>
          <div className="relative">
            <input
              id="input-area-sq-mtrs"
              type="number"
              readOnly
              placeholder="Sq.Yards × 0.836127"
              value={property.areaSqMtrs}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold cursor-not-allowed"
            />
            <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-medium">
              Sq.Mtrs
            </span>
          </div>
        </div>
      </div>

      {/* Optional toggle when not 'House' */}
      {property.propertyType !== 'House' && (
        <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="flex items-center gap-2">
            <Home className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-700">
              Plot లో నిర్మించిన ఇల్లు / భవనం ఉందా? (Include House Structure inside Plot)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (activeHousesList.length > 0) {
                const disabled = currentHouses.map((h) => ({ ...h, enabled: false }));
                onChange({
                  ...property,
                  house: { ...(currentHouses[0] || {}), enabled: false },
                  houses: disabled,
                });
              } else {
                const enabledList = currentHouses.map((h, i) => (i === 0 ? { ...h, enabled: true } : h));
                if (enabledList.length === 0) {
                  handleAddHouse();
                } else {
                  onChange({
                    ...property,
                    house: { ...enabledList[0], enabled: true },
                    houses: enabledList,
                  });
                }
              }
            }}
            className={`px-3 py-1 text-xs font-semibold rounded-md border transition-all cursor-pointer ${
              activeHousesList.length > 0
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            {activeHousesList.length > 0 ? `✓ ${activeHousesList.length} House(s) Enabled` : '+ Add House Sketch'}
          </button>
        </div>
      )}

      {/* ================= HOUSE MEASUREMENTS & SKETCH CONFIGURATION CARD ================= */}
      {isHouseActive && (
        <div id="section-house-details" className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-rose-700 text-white rounded-lg">
                <Home className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  House Measurements & Sketch Drawing
                  <span className="text-[10px] bg-white text-slate-700 font-semibold px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                    {activeHousesList.length} {activeHousesList.length === 1 ? 'Structure' : 'Structures'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600">
                  ఇంటి లేదా భవనాల కొలతలు, రూఫ్ టైపు మరియు సందుల వివరాలు స్కెచ్‌లో ఆటోమేటిక్‌గా డ్రా అవుతాయి
                </p>
              </div>
            </div>
          </div>

          {/* Consolidated Plinth Area Summary if multiple structures */}
          {currentHouses.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white rounded-lg border border-slate-200/90 text-xs">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-rose-700" />
                <span className="font-bold text-slate-700">Total Combined Plinth Area:</span>
                <span className="font-mono tabular-nums font-bold text-rose-700">
                  {currentHouses
                    .filter((h) => h.enabled !== false)
                    .reduce((sum, h) => {
                      const val = typeof h.plinthAreaSqFt === 'number' ? h.plinthAreaSqFt : parseFloat(String(h.plinthAreaSqFt) || '0');
                      return sum + (isNaN(val) ? 0 : val);
                    }, 0)
                    .toFixed(2)}{' '}
                  Sq.Ft.
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-mono tabular-nums font-semibold text-slate-600">
                  {(
                    currentHouses
                      .filter((h) => h.enabled !== false)
                      .reduce((sum, h) => {
                        const val = typeof h.plinthAreaSqFt === 'number' ? h.plinthAreaSqFt : parseFloat(String(h.plinthAreaSqFt) || '0');
                        return sum + (isNaN(val) ? 0 : val);
                      }, 0) / 9
                  ).toFixed(2)}{' '}
                  Sq.Yards
                </span>
              </div>
              <span className="text-[11px] text-slate-600 font-semibold tabular-nums">
                ({activeHousesList.length} of {currentHouses.length} structures active in sketch)
              </span>
            </div>
          )}

          {/* List of Houses / Structures */}
          <div className="space-y-4">
            {currentHouses.map((house, idx) => {
              const isEnabled = house.enabled !== false;
              return (
                <div
                  key={house.id || `house-card-${idx}`}
                  id={`house-card-${idx}`}
                  className={`bg-white rounded-xl border p-4 space-y-3.5 transition-all ${
                    isEnabled ? 'border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)]' : 'border-slate-200 opacity-60 bg-slate-50'
                  }`}
                >
                  {/* Structure Item Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 text-xs font-bold bg-slate-900 text-white rounded-md tabular-nums">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {/* Enable/Disable Toggle */}
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1 rounded-md cursor-pointer transition-colors">
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          onChange={(e) => handleHouseItemUpdate(idx, { enabled: e.target.checked })}
                          className="rounded accent-rose-700 w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>Active in Drawing (డ్రాయింగ్‌లో చూపించు)</span>
                      </label>

                      {/* Remove Button */}
                      {currentHouses.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveHouse(idx)}
                          className="p-1 text-slate-400 hover:text-rose-700 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Remove this house structure"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ================= DEDICATED STRUCTURE LOCATION (స్థానం) SECTION ================= */}
                  <div className="p-3 bg-[#F8FAFC] rounded-xl border border-slate-200/90 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-slate-900 text-white rounded-md">
                          <MapPin className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                            Structure #{idx + 1} Location (ప్లాట్‌లో ఇంటి స్థానం / పొజిషన్)
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-1.5 py-0.2 rounded-md uppercase">
                              Enabled
                            </span>
                          </label>
                          <span className="text-[10.5px] text-slate-600 block">
                            ఈ ఆప్షన్ మార్చడం ద్వారా స్కెచ్‌లో ఇంటి స్థానం (మధ్యలో, కార్నర్స్ లేదా హద్దుల వద్దకు) ఆటోమేటిక్‌గా మారుతుంది
                          </span>
                        </div>
                      </div>

                      {/* Dropdown Select */}
                      <div className="flex items-center gap-1.5">
                        <select
                          id={`select-house-position-${idx}`}
                          value={house.position || (idx === 0 ? 'center' : 'attached-east')}
                          onChange={(e) => handleHouseItemUpdate(idx, { position: e.target.value as HouseDetails['position'] })}
                          className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 cursor-pointer"
                        >
                          {idx === 0 ? (
                            <>
                              <option value="center">🎯 Center of Plot (ప్లాట్ మధ్యలో)</option>
                              <option value="north-west">↖️ North-West Corner (వాయువ్యం కార్నర్)</option>
                              <option value="north-east">↗️ North-East Corner (ఈశాన్యం కార్నర్)</option>
                              <option value="south-west">↙️ South-West Corner (నైరుతి కార్నర్)</option>
                              <option value="south-east">↘️ South-East Corner (ఆగ్నేయం కార్నర్)</option>
                              <option value="west">⬅️ West Side / Left (పడమర వైపు)</option>
                              <option value="east">➡️ East Side / Right (తూర్పు వైపు)</option>
                              <option value="north">⬆️ North Side / Rear (ఉత్తరం / వెనుక)</option>
                              <option value="south">⬇️ South Side / Front (దక్షిణం / ముందు)</option>
                              <option value="custom">📐 Custom Setbacks Driven (సందుల కొలతల ప్రకారం)</option>
                            </>
                          ) : (
                            <>
                              <optgroup label="🏠 Main House ఆనుకొని (Attached to Main House)">
                                <option value="attached-center">Main House Middle (మెయిన్ హౌస్ మధ్యలో)</option>
                                <option value="attached-west">Main House Left Side (మెయిన్ హౌస్ ఎడమవైపు)</option>
                                <option value="attached-east">Main House Right Side (మెయిన్ హౌస్ కుడివైపు)</option>
                                <option value="attached-north">Main House Rear (మెయిన్ హౌస్ వెనుక)</option>
                                <option value="attached-south">Main House Front (మెయిన్ హౌస్ ముందు)</option>
                                <option value="attached-nw-corner">Main House NW Corner (మెయిన్ హౌస్ వాయువ్యం)</option>
                                <option value="attached-ne-corner">Main House NE Corner (మెయిన్ హౌస్ ఈశాన్యం)</option>
                                <option value="attached-sw-corner">Main House SW Corner (మెయిన్ హౌస్ నైరుతి)</option>
                                <option value="attached-se-corner">Main House SE Corner (మెయిన్ హౌస్ ఆగ్నేయం)</option>
                              </optgroup>
                              <optgroup label="🗺️ Plot Corners & Sides (ప్లాట్ హద్దుల ప్రకారం)">
                                <option value="center">Plot Center (ప్లాట్ మధ్యలో)</option>
                                <option value="north-west">Plot North-West Corner (ప్లాట్ వాయువ్యం కార్నర్)</option>
                                <option value="north-east">Plot North-East Corner (ప్లాట్ ఈశాన్యం కార్నర్)</option>
                                <option value="south-west">Plot South-West Corner (ప్లాట్ నైరుతి కార్నర్)</option>
                                <option value="south-east">Plot South-East Corner (ప్లాట్ ఆగ్నేయం కార్నర్)</option>
                                <option value="west">Plot West Side (ప్లాట్ పడమర)</option>
                                <option value="east">Plot East Side (ప్లాట్ తూర్పు)</option>
                                <option value="north">Plot North Side (ప్లాట్ ఉత్తరం)</option>
                                <option value="south">Plot South Side (ప్లాట్ దక్షిణం)</option>
                                <option value="custom">Custom Setbacks (సందుల కొలతల ప్రకారం)</option>
                              </optgroup>
                            </>
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Quick Position Selector (Matching screenshot exactly) */}
                    <div className="pt-2.5 border-t border-slate-200/90 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-bold text-slate-700 tracking-wide uppercase">
                          QUICK POSITION SELECTOR (స్థానం మార్చడానికి క్లిక్ చేయండి):
                        </label>
                        <div className="border border-rose-300 bg-white px-2.5 py-0.5 rounded text-rose-600 font-bold text-[11px] font-mono tracking-wider shadow-2xs">
                          CURRENT :&nbsp;&nbsp;{(() => {
                            const cur = house.position || (idx === 0 ? 'center' : 'attached-east');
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

                      {/* 10 Option Buttons in 2 Rows x 5 Columns */}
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
                          const cur = house.position || (idx === 0 ? 'center' : 'attached-east');
                          const isSelected = cur === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleHouseItemUpdate(idx, { position: opt.id as HouseDetails['position'] })}
                              className={`py-2 px-2 rounded-lg border text-xs font-semibold text-center flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0B132B] text-white border-[#0B132B] shadow-sm font-bold'
                                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-300 shadow-2xs'
                              }`}
                            >
                              <span className="text-sm leading-none shrink-0">{opt.icon}</span>
                              <span className="truncate">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Move House Position (Only shown when Custom / సందులు is selected) */}
                    {(house.position === 'custom') && (
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200/90 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <Move className="w-3.5 h-3.5 text-slate-700" />
                          Move House Position:
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 font-mono tabular-nums">
                            X: {house.offsetX || 0}, Y: {house.offsetY || 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleHouseItemUpdate(idx, { offsetX: 0, offsetY: 0 })}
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
                            handleHouseItemUpdate(idx, {
                              offsetX: Math.max(-250, (house.offsetX || 0) - 10),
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
                            handleHouseItemUpdate(idx, {
                              offsetY: Math.max(-250, (house.offsetY || 0) - 10),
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
                            handleHouseItemUpdate(idx, {
                              offsetY: Math.min(250, (house.offsetY || 0) + 10),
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
                            handleHouseItemUpdate(idx, {
                              offsetX: Math.min(250, (house.offsetX || 0) + 10),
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
                            value={house.offsetX || 0}
                            onChange={(e) =>
                              handleHouseItemUpdate(idx, {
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
                            value={house.offsetY || 0}
                            onChange={(e) =>
                              handleHouseItemUpdate(idx, {
                                offsetY: parseInt(e.target.value, 10),
                              })
                            }
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                          />
                        </div>
                      </div>
                    </div>
                    )}
                  </div>

                  {/* House Dimensions: Width & Length (when North==South and East==West) vs 4-Side N/S/E/W (when different) */}
                  <div className="space-y-3">
                    {(() => {
                      const nRaw = (house.northDimRaw ?? house.widthRaw ?? '').trim();
                      const sRaw = (house.southDimRaw ?? house.widthRaw ?? '').trim();
                      const eRaw = (house.eastDimRaw ?? house.lengthRaw ?? '').trim();
                      const wRaw = (house.westDimRaw ?? house.lengthRaw ?? '').trim();
                      const areSidesSame = (nRaw === sRaw) && (eRaw === wRaw);
                      const isCustom = showCustomHouseDims[idx] ?? !areSidesSame;

                      if (!isCustom) {
                        return (
                          <div className="space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Width */}
                              <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                  Width / వెడల్పు (ఉత్తరం & దక్షిణం) <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  placeholder={isMeters ? 'e.g. 7.32' : 'e.g. 28\'-0"'}
                                  value={house.widthRaw ?? house.northDimRaw ?? (isMeters ? '7.32' : '28\'-0"')}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const num = parseDimensionValue(val, isMeters, 28);
                                    handleHouseItemUpdate(idx, {
                                      widthRaw: val,
                                      widthFeet: num,
                                      northDimRaw: val,
                                      southDimRaw: val,
                                      northDimFeet: num,
                                      southDimFeet: num,
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                                />
                                <span className="text-[10px] text-slate-500 block">
                                  Width: {house.widthFeet ?? 28} {isMeters ? 'm' : 'ft'}
                                </span>
                              </div>

                              {/* Length */}
                              <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                  Length / పొడవు (తూర్పు & పడమర) <span className="text-rose-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  placeholder={isMeters ? 'e.g. 12.76' : 'e.g. 41\'-10"'}
                                  value={house.lengthRaw ?? house.eastDimRaw ?? (isMeters ? '12.76' : '41\'-10"')}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const num = parseDimensionValue(val, isMeters, 41.85);
                                    handleHouseItemUpdate(idx, {
                                      lengthRaw: val,
                                      lengthFeet: num,
                                      eastDimRaw: val,
                                      westDimRaw: val,
                                      eastDimFeet: num,
                                      westDimFeet: num,
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                                />
                                <span className="text-[10px] text-slate-500 block">
                                  Length: {house.lengthFeet ?? 41.85} {isMeters ? 'm' : 'ft'}
                                </span>
                              </div>
                            </div>

                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => setShowCustomHouseDims((prev) => ({ ...prev, [idx]: true }))}
                                className="text-[10.5px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded border border-rose-200 cursor-pointer flex items-center gap-1"
                              >
                                <span>+ Custom 4-Side Dims (North/South/East/West)</span>
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {/* North */}
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                North (ఉత్తరం) <span className="text-rose-600">*</span>
                              </label>
                              <input
                                id={`input-house-north-${idx}`}
                                type="text"
                                placeholder={isMeters ? 'e.g. 7.32' : 'e.g. 24\'-0"'}
                                value={house.northDimRaw ?? house.widthRaw ?? (isMeters ? '7.32' : '24\'-0"')}
                                onChange={(e) => handleHouseItemUpdate(idx, { northDimRaw: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                North: {house.northDimFeet ?? house.widthFeet ?? (isMeters ? 7.32 : 24)} {isMeters ? 'm' : 'ft'}
                              </span>
                            </div>

                            {/* South */}
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                South (దక్షిణం) <span className="text-rose-600">*</span>
                              </label>
                              <input
                                id={`input-house-south-${idx}`}
                                type="text"
                                placeholder={isMeters ? 'e.g. 7.32' : 'e.g. 24\'-0"'}
                                value={house.southDimRaw ?? house.widthRaw ?? (isMeters ? '7.32' : '24\'-0"')}
                                onChange={(e) => handleHouseItemUpdate(idx, { southDimRaw: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                South: {house.southDimFeet ?? house.widthFeet ?? (isMeters ? 7.32 : 24)} {isMeters ? 'm' : 'ft'}
                              </span>
                            </div>

                            {/* East */}
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                East (తూర్పు) <span className="text-rose-600">*</span>
                              </label>
                              <input
                                id={`input-house-east-${idx}`}
                                type="text"
                                placeholder={isMeters ? 'e.g. 10.97' : 'e.g. 36\'-0"'}
                                value={house.eastDimRaw ?? house.lengthRaw ?? (isMeters ? '10.97' : '36\'-0"')}
                                onChange={(e) => handleHouseItemUpdate(idx, { eastDimRaw: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                East: {house.eastDimFeet ?? house.lengthFeet ?? (isMeters ? 10.97 : 36)} {isMeters ? 'm' : 'ft'}
                              </span>
                            </div>

                            {/* West */}
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                West (పడమర) <span className="text-rose-600">*</span>
                              </label>
                              <input
                                id={`input-house-west-${idx}`}
                                type="text"
                                placeholder={isMeters ? 'e.g. 10.97' : 'e.g. 36\'-0"'}
                                value={house.westDimRaw ?? house.lengthRaw ?? (isMeters ? '10.97' : '36\'-0"')}
                                onChange={(e) => handleHouseItemUpdate(idx, { westDimRaw: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                West: {house.westDimFeet ?? house.lengthFeet ?? (isMeters ? 10.97 : 36)} {isMeters ? 'm' : 'ft'}
                              </span>
                            </div>
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => setShowCustomHouseDims((prev) => ({ ...prev, [idx]: false }))}
                              className="text-[10.5px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded border border-slate-200 cursor-pointer flex items-center gap-1"
                            >
                              <span>← Switch to Simple Width & Length</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Structure / Roof Type */}
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Structure / Roof Type
                        </label>
                        <select
                          value={
                            [
                              'R.C.C. Building',
                              'R.C.C. Roof House',
                              'Ground Floor House',
                              'G + 1 Upper Floor',
                              'G + 2 Upper Floors',
                              'Independent House / Villa',
                              'Tiled House',
                              'A.C. Sheet Roof House',
                              'Madras Terrace House',
                              'Commercial Building',
                              'Shed Structure',
                            ].includes(house.structureType ?? 'R.C.C. Building')
                              ? (house.structureType ?? 'R.C.C. Building')
                              : 'custom'
                          }
                          onChange={(e) => {
                            if (e.target.value === 'custom') {
                              handleHouseItemUpdate(idx, { structureType: '' });
                            } else {
                              handleHouseItemUpdate(idx, { structureType: e.target.value });
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-rose-500 text-slate-800"
                        >
                          <option value="R.C.C. Building">R.C.C. Building</option>
                          <option value="R.C.C. Roof House">R.C.C. Roof House</option>
                          <option value="Ground Floor House">Ground Floor House</option>
                          <option value="G + 1 Upper Floor">G + 1 Upper Floor</option>
                          <option value="G + 2 Upper Floors">G + 2 Upper Floors</option>
                          <option value="Independent House / Villa">Independent Villa</option>
                          <option value="Tiled House">Tiled House</option>
                          <option value="A.C. Sheet Roof House">A.C. Sheet Roof House</option>
                          <option value="Madras Terrace House">Madras Terrace House</option>
                          <option value="Commercial Building">Commercial Building</option>
                          <option value="Shed Structure">Shed Structure</option>
                          <option value="custom">Other / Custom Structure...</option>
                        </select>
                        {(![
                          'R.C.C. Building',
                          'R.C.C. Roof House',
                          'Ground Floor House',
                          'G + 1 Upper Floor',
                          'G + 2 Upper Floors',
                          'Independent House / Villa',
                          'Tiled House',
                          'A.C. Sheet Roof House',
                          'Madras Terrace House',
                          'Commercial Building',
                          'Shed Structure',
                        ].includes(house.structureType ?? 'R.C.C. Building') ||
                          house.structureType === '') && (
                          <input
                            type="text"
                            placeholder="Enter custom structure / roof type"
                            value={house.structureType ?? ''}
                            onChange={(e) => handleHouseItemUpdate(idx, { structureType: e.target.value })}
                            className="w-full mt-1 px-2.5 py-1 text-xs font-semibold bg-white border border-rose-400 rounded focus:ring-1 focus:ring-rose-500 text-slate-900"
                          />
                        )}
                        {boundaries && onUpdateBoundaries && (
                          <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-bold text-slate-600">
                                Badge Scale (R.C.C. Building సైజు):
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-extrabold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                  {boundaries.houseLabelScale ?? 100}%
                                </span>
                                {(boundaries.houseLabelScale ?? 100) !== 100 && (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateBoundaries({ ...boundaries, houseLabelScale: 100 })}
                                    className="text-[9px] text-slate-500 hover:text-slate-900 underline cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="range"
                              min="40"
                              max="200"
                              step="5"
                              value={boundaries.houseLabelScale ?? 100}
                              onChange={(e) =>
                                onUpdateBoundaries({
                                  ...boundaries,
                                  houseLabelScale: parseInt(e.target.value, 10),
                                })
                              }
                              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-600"
                            />
                          </div>
                        )}
                      </div>

                      {/* Plinth Area */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                            Plinth Area (Sq.Ft.)
                          </label>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            value={house.plinthAreaSqFt !== undefined ? String(house.plinthAreaSqFt) : ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const num = parseFloat(val);
                              handleHouseItemUpdate(idx, {
                                plinthAreaSqFt: Number.isFinite(num) ? num : '',
                                plinthAreaSqYds: !isNaN(num) ? Math.round((num / 9) * 100) / 100 : '',
                              });
                            }}
                            placeholder="e.g. 1172.00"
                            className="w-full px-2.5 py-1.5 text-xs font-mono font-black bg-white border border-rose-300 rounded text-rose-950 focus:ring-1 focus:ring-rose-500"
                          />
                          <span className="absolute right-2 top-1.5 text-[10px] text-slate-500 font-bold">
                            {house.plinthAreaSqYds ? `${house.plinthAreaSqYds} Yds` : ''}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block">
                          Avg: {house.widthFeet ?? 28} × {house.lengthFeet ?? 41.85} {isMeters ? 'm' : 'ft'}
                        </span>
                      </div>
                    </div>

                  {/* Setbacks for this structure */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1">
                        <Ruler className="w-3 h-3 text-rose-600" />
                        Setbacks & Open Spaces (సందుల కొలతలు):
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={house.showMeasurements !== false}
                            onChange={(e) => handleHouseItemUpdate(idx, { showMeasurements: e.target.checked })}
                            className="rounded text-rose-600 w-3 h-3 cursor-pointer"
                          />
                          Show Dims
                        </label>
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={house.showSetbacks !== false}
                            onChange={(e) => handleHouseItemUpdate(idx, { showSetbacks: e.target.checked })}
                            className="rounded text-rose-600 w-3 h-3 cursor-pointer"
                          />
                          Show Setbacks
                        </label>
                        <button
                          type="button"
                          onClick={() => handleAutoCalcHouseFromSetbacks(idx)}
                          className="px-2 py-0.5 text-[10px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded cursor-pointer"
                          title="Auto-calculate house dimensions from plot minus setbacks"
                        >
                          Auto-Calc
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAutoBalanceSetbacks(idx)}
                          className="px-2 py-0.5 text-[10px] font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded cursor-pointer"
                          title="Evenly balance setbacks around this house"
                        >
                          Center House
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                        <label className="block text-[9px] font-bold text-slate-500 uppercase">
                          South (Front) Open:
                        </label>
                        <input
                          type="text"
                          value={house.setbackSouth ?? ''}
                          onChange={(e) => handleHouseItemUpdate(idx, { setbackSouth: e.target.value })}
                          placeholder={isMeters ? 'e.g. 3.66' : 'e.g. 12\'-0"'}
                          className="mt-0.5 w-full px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded focus:ring-1 focus:ring-rose-500"
                        />
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                        <label className="block text-[9px] font-bold text-slate-500 uppercase">
                          North (Rear) Open:
                        </label>
                        <input
                          type="text"
                          value={house.setbackNorth ?? ''}
                          onChange={(e) => handleHouseItemUpdate(idx, { setbackNorth: e.target.value })}
                          placeholder={isMeters ? 'e.g. 3.66' : 'e.g. 12\'-0"'}
                          className="mt-0.5 w-full px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded focus:ring-1 focus:ring-rose-500"
                        />
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                        <label className="block text-[9px] font-bold text-slate-500 uppercase">
                          West (Left) Open:
                        </label>
                        <input
                          type="text"
                          value={house.setbackWest ?? ''}
                          onChange={(e) => handleHouseItemUpdate(idx, { setbackWest: e.target.value })}
                          placeholder={isMeters ? 'e.g. 2.44' : 'e.g. 8\'-0"'}
                          className="mt-0.5 w-full px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded focus:ring-1 focus:ring-rose-500"
                        />
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                        <label className="block text-[9px] font-bold text-slate-500 uppercase">
                          East (Right) Open:
                        </label>
                        <input
                          type="text"
                          value={house.setbackEast ?? ''}
                          onChange={(e) => handleHouseItemUpdate(idx, { setbackEast: e.target.value })}
                          placeholder={isMeters ? 'e.g. 2.44' : 'e.g. 8\'-0"'}
                          className="mt-0.5 w-full px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded focus:ring-1 focus:ring-rose-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Action: Add Structure Button */}
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              id="btn-add-house-bottom"
              onClick={handleAddHouse}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-dashed border-slate-300 hover:border-rose-700/60 rounded-xl transition-all cursor-pointer w-full justify-center"
            >
              <Plus className="w-4 h-4 text-rose-700" />
              Add Another House / Out-House / Shed to Drawing (మరొక ఇల్లు లేదా షెడ్ జోడించండి)
            </button>
          </div>
        </div>
      )}

      {/* Location Details Sub-grid */}
      <div className="pt-2 border-t border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-rose-700" />
            Location & Identification Details
          </h3>

          {isPlotType && (
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 border border-slate-200/90 rounded-lg p-1">
              <span className="text-[10px] font-bold text-slate-600 uppercase flex items-center gap-1 px-1.5">
                <Sparkles className="w-3 h-3 text-rose-700" /> Plot Template:
              </span>
              <button
                type="button"
                id="btn-template-plot-near-hno"
                onClick={() => handleUpdatePlotTemplate('near_hno')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-all ${
                  property.locationTemplateType === 'near_hno' || !property.locationTemplateType
                    ? 'bg-slate-900 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
                }`}
              >
                Near H.No.
              </button>
              <button
                type="button"
                id="btn-template-adjacent-hno"
                onClick={() => handleUpdatePlotTemplate('adjacent_hno')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-all ${
                  property.locationTemplateType === 'adjacent_hno'
                    ? 'bg-slate-900 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
                }`}
              >
                Adjacent H.No.
              </button>
              <button
                type="button"
                id="btn-template-opp-hno"
                onClick={() => handleUpdatePlotTemplate('opp_hno')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-all ${
                  property.locationTemplateType === 'opp_hno'
                    ? 'bg-slate-900 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
                }`}
              >
                Opp. H.No.
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Survey No */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                {isPlotType ? 'Survey No / Survey No/s.' : 'Survey No.'}{' '}
                <span className="text-[10px] font-normal text-slate-500">
                  {isPlotType ? '(సర్వే నెం. - ఐచ్ఛికం)' : '(సర్వే నెం. - ఐచ్ఛికం)'}
                </span>
              </label>
              {isHouseLikeType && property.surveyNo?.trim() && (
                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-200/70">
                  Survey Active
                </span>
              )}
              {isPlotType && property.surveyNo?.trim() && (
                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md border border-slate-200">
                  Survey Active
                </span>
              )}
            </div>
            <div className="relative">
              <input
                id="input-survey-no"
                type="text"
                placeholder={isPlotType ? "e.g. 848/B & 848/C or 124/A" : "e.g. 508/B or 124/A"}
                value={property.surveyNo || ''}
                onChange={(e) => handleSurveyNoChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
              />
            </div>
          </div>

          {/* Plot No */}
          {property.propertyType !== 'Open Place' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                {isPlotType ? 'Open Plot No.' : 'Plot No.'}{' '}
                <span className="text-[10px] font-normal text-slate-500">
                  {isPlotType ? '(ఓపెన్ ప్లాట్ నెం.)' : '(ప్లాట్ నెం.)'}
                </span>
              </label>
              {isHouseLikeType && property.plotNo?.trim() && (
                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-200/70">
                  Plot Active
                </span>
              )}
              {isPlotType && (
                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md border border-slate-200">
                  Open Plot
                </span>
              )}
            </div>
            <div className="relative">
              <input
                id="input-plot-no"
                type="text"
                placeholder={isPlotType ? "e.g. 25 or 12/Part" : "e.g. 45 or 12/Part"}
                value={property.plotNo || ''}
                onChange={(e) => handlePlotNoChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
              />
            </div>
          </div>
          )}

          {/* House No / Bearing H.No or Near / Adjacent H.No */}
          {isHouseLikeType ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  {property.propertyType === 'Demolished House'
                    ? 'Bearing Dismantled H.No.'
                    : property.propertyType === 'Part Open Place'
                    ? 'Bearing H.No. (PART)'
                    : 'Bearing H.No.'}{' '}
                  <span className="text-[10px] font-normal text-slate-500">
                    {property.propertyType === 'Demolished House'
                      ? '(కూల్చిన ఇల్లు హౌస్ నెం.)'
                      : property.propertyType === 'Part Open Place'
                      ? '(బేరింగ్ హౌస్ నెం. - పార్ట్)'
                      : '(బేరింగ్ హౌస్ నెం.)'}
                  </span>
                </label>
                <div className="flex items-center gap-1">
                  <select
                    id="select-house-authority"
                    value={property.houseAuthority || 'Municipal Council House No.'}
                    onChange={(e) => {
                      const newAuth = e.target.value;
                      const rawH = property.houseNo?.trim() || '';
                      const rawP = property.plotNo?.trim() || '';
                      const newNearHNo = computeBearingLocationString(property.propertyType, rawH, rawP, newAuth);
                      onChange({
                        ...property,
                        houseAuthority: newAuth,
                        nearHNo: newNearHNo,
                      });
                    }}
                    className="text-[10px] font-semibold bg-rose-50 border border-rose-200 text-rose-800 rounded px-1.5 py-0.5"
                  >
                    <option value="Municipal Council House No.">Municipal Council House No.</option>
                    <option value="Gram Panchayat House No.">Gram Panchayat House No.</option>
                    <option value="Municipal Corporation House No.">Municipal Corporation House No.</option>
                    <option value="House No.">House No.</option>
                    <option value="H.No.">H.No.</option>
                  </select>
                  {property.houseNo?.trim() && (
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                      H.No. Active
                    </span>
                  )}
                </div>
              </div>
              <div className="relative">
                <input
                  id="input-bearing-hno"
                  type="text"
                  placeholder="e.g. 6-5-48/2 or 3-45/1"
                  value={property.houseNo || ''}
                  onChange={(e) => handleHouseNoChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 font-medium text-slate-900"
                />
              </div>
            </div>
          ) : isPlotType ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  {property.locationTemplateType === 'adjacent_hno'
                    ? 'Adjacent H.No.'
                    : property.locationTemplateType === 'opp_hno'
                    ? 'Opp. H.No.'
                    : property.locationTemplateType === 'beside_hno'
                    ? 'Beside H.No.'
                    : property.locationTemplateType === 'near_hno'
                    ? 'Near H.No.'
                    : property.locationTemplateType === 'part_open_place_hno'
                    ? 'Part Open Place H.No. (PART)'
                    : property.locationTemplateType === 'demolished_house_hno'
                    ? 'Demolished House H.No.'
                    : 'Near/Adjacent H.No.'}{' '}
                  <span className="text-[10px] font-normal text-slate-500">(ల్యాండ్‌మార్క్ హౌస్ నెం.)</span>
                </label>
                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md border border-slate-200">
                  Plot Template
                </span>
              </div>
              <div className="relative">
                <input
                  id="input-landmark-hno"
                  type="text"
                  placeholder="e.g. 9-7-8 or 12-108"
                  value={property.houseNo || ''}
                  onChange={(e) => handlePlotHNoChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-900"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Near H.No.
              </label>
              <div className="relative">
                <Home className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  id="input-near-hno"
                  type="text"
                  placeholder="e.g. 3-45/1 or 12-108"
                  value={property.nearHNo}
                  onChange={(e) => onChange({ ...property, nearHNo: e.target.value })}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
                />
              </div>
            </div>
          )}

          {/* Locality */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Locality
            </label>
            <input
              id="input-locality"
              type="text"
              list="locality-suggestions"
              placeholder="e.g. Thukkaraopally/Ganeshnagar or Sri Sai Nagar"
              value={property.locality}
              onChange={(e) => onChange({ ...property, locality: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
            />
            <datalist id="locality-suggestions">
              {LOCALITY_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          {/* Village */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Village <span className="text-rose-600">*</span>
            </label>
            <input
              id="input-village"
              type="text"
              list="village-suggestions"
              placeholder="e.g. Sircilla or Kompally"
              value={property.village}
              onChange={(e) => onChange({ ...property, village: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
            />
            <datalist id="village-suggestions">
              {VILLAGE_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          {/* Mandal */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Mandal <span className="text-rose-600">*</span>
            </label>
            <input
              id="input-mandal"
              type="text"
              list="mandal-suggestions"
              placeholder="e.g. Sircilla or Quthbullapur"
              value={property.mandal}
              onChange={(e) => onChange({ ...property, mandal: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
            />
            <datalist id="mandal-suggestions">
              {MANDAL_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          {/* District */}
          <div className="space-y-1.5 md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              District
            </label>
            <input
              id="input-district"
              type="text"
              list="district-suggestions"
              placeholder="e.g. Rajanna Sircilla or Medchal-Malkajgiri"
              value={property.district}
              onChange={(e) => onChange({ ...property, district: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-700/20 focus:border-rose-700 font-medium text-slate-800"
            />
            <datalist id="district-suggestions">
              {DISTRICT_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Live Identification Deed Template Preview */}
        <div className="mt-4 p-3.5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-rose-700" />
              {isPlotType ? 'Open Plot Legal Description Preview (ఓపెన్ ప్లాట్ లీగల్ డిస్క్రిప్షన్)' : 'Registration Deed Format Line (రిజిస్ట్రేషన్ దస్తావేజు టెంప్లేట్)'}
            </span>
            <span className="text-[10px] text-slate-400 font-mono">Auto-generated</span>
          </div>
          {isPlotType ? (
            <div className="p-3 bg-white border border-slate-200/90 rounded-lg text-xs font-mono text-slate-800 leading-relaxed">
              <span className="font-bold text-rose-700">
                {property.propertyType === 'Open Place'
                  ? 'THE OPEN PLACE,'
                  : property.propertyType === 'Part Open Place'
                  ? (property.plotNo && property.plotNo.trim() ? `THE PART OPEN PLACE / PLOT NO.${property.plotNo.trim()},` : 'THE PART OPEN PLACE,')
                  : property.propertyType === 'Demolished House'
                  ? (property.houseNo && property.houseNo.trim() ? `THE DEMOLISHED HOUSE BEARING H.NO.${property.houseNo.trim()},` : 'THE DEMOLISHED HOUSE,')
                  : (property.plotNo && property.plotNo.trim() ? `THE OPEN PLOT NO.${property.plotNo.trim()},` : 'THE OPEN PLOT,')}
              </span>{' '}
              {property.areaSqYards ? (
                <>
                  ADMEASURING A TOTAL AREA OF{' '}
                  <span className="font-bold text-slate-900">{typeof property.areaSqYards === 'number' ? property.areaSqYards.toFixed(2) : property.areaSqYards}</span> SQUARE YARDS
                  {property.areaSqMtrs ? (
                    <>
                      {' '}EQUIVALENT TO{' '}
                      <span className="font-bold text-slate-900">{typeof property.areaSqMtrs === 'number' ? property.areaSqMtrs.toFixed(2) : property.areaSqMtrs}</span> SQUARE METERS
                    </>
                  ) : null},
                </>
              ) : null}
              {property.surveyNo?.trim() ? (
                <>
                  {' '}SURVEY NO/S.{' '}
                  <span className="font-bold text-slate-900">{property.surveyNo.trim()}</span>,
                </>
              ) : null}
              {property.nearHNo?.trim() ? (
                <>
                  {' '}SITUATED{' '}
                  <span className="font-bold text-blue-700 underline decoration-blue-300">
                    {property.nearHNo.trim()}
                  </span>
                  {property.locality?.trim() ? ' OF ' : ', '}
                </>
              ) : (property.locality?.trim() || property.village?.trim()) ? (
                <> SITUATED AT </>
              ) : null}
              {property.locality?.trim() ? (
                <>
                  ‘<span className="font-bold text-blue-700">{property.locality.trim().toUpperCase()}</span>’ LOCALITY OF{' '}
                </>
              ) : null}
              {property.village?.trim() ? (
                <span className="font-bold text-slate-900">
                  {(() => {
                    const v = property.village.trim().replace(/\s+VILLAGE$/i, '');
                    return `${v.toUpperCase()} VILLAGE`;
                  })()}
                </span>
              ) : null}
              {property.mandal?.trim() ? (
                <span className="font-bold text-slate-900">
                  , {(() => {
                    const m = property.mandal.trim().replace(/\s+MANDAL$/i, '');
                    return `${m.toUpperCase()} MANDAL`;
                  })()}
                </span>
              ) : null}
              {property.district?.trim() ? `, ${property.district.trim().toUpperCase()}` : ''}.
            </div>
          ) : (
            <div className="p-3 bg-white border border-rose-200 rounded-lg text-xs font-mono text-slate-800 leading-relaxed space-y-1.5 uppercase">
              <div className="text-[10px] font-bold text-rose-700 uppercase tracking-wide">
                Exact Legal Deed Description (రిజిస్ట్రేషన్ లీగల్ దస్తావేజు టెంప్లేట్):
              </div>
              <div className="leading-relaxed uppercase">
                ALL THAT THE{' '}
                <span className="font-bold text-rose-700">
                  {(() => {
                    if (property.propertyType === 'Part Open Place') {
                      return 'OPEN PLACE';
                    }
                    if (property.propertyType === 'Demolished House') {
                      return 'OPEN PLACE TOGETHER WITH THE DISMANTLED HOUSE';
                    }
                    if (activeHousesList.length > 1) {
                      const structNames = activeHousesList
                        .map(h => (h.structureType?.trim() || 'R.C.C. Building').replace(/\s+with\s+open\s+place$/i, '').trim())
                        .filter(Boolean);
                      if (structNames.length === 2) {
                        return `${structNames[0]} AND ${structNames[1]} WITH OPEN PLACE`.toUpperCase();
                      } else if (structNames.length > 2) {
                        return `${structNames.slice(0, -1).join(', ')} AND ${structNames[structNames.length - 1]} WITH OPEN PLACE`.toUpperCase();
                      }
                    }
                    const st = activeHousesList[0]?.structureType?.trim() || property.house?.structureType?.trim() || 'R.C.C. Building';
                    return (st.toLowerCase().includes('with open place') ? st : `${st} with open place`).toUpperCase();
                  })()}
                </span>
                {(() => {
                  const rawH = property.houseNo?.trim();
                  if (!rawH) {
                    if (property.propertyType === 'Part Open Place') {
                      return <> <span className="font-bold text-rose-700">(PART)</span></>;
                    }
                    return null;
                  }
                  const auth = (property.houseAuthority || 'Municipal Council House No.').trim();
                  let display = '';
                  if (rawH.toLowerCase().startsWith('bearing ')) {
                    display = rawH;
                  } else if (
                    rawH.toLowerCase().startsWith('municipal council') ||
                    rawH.toLowerCase().startsWith('gram panchayat') ||
                    rawH.toLowerCase().startsWith('municipal corporation') ||
                    rawH.toLowerCase().startsWith('house no') ||
                    rawH.toLowerCase().startsWith('h.no')
                  ) {
                    display = `bearing ${rawH}`;
                  } else {
                    const authPrefix = auth.toLowerCase().startsWith('bearing ') ? auth : `bearing ${auth}`;
                    const cleanH = rawH.startsWith('.') ? rawH.substring(1).trim() : rawH;
                    display = authPrefix.endsWith('.') ? `${authPrefix}${cleanH}` : `${authPrefix}.${cleanH}`;
                  }
                  if (property.propertyType === 'Part Open Place') {
                    display = `${display} (PART)`;
                  }
                  return <> <span className="font-bold text-rose-700">{display.toUpperCase()}</span></>;
                })()}
                {property.areaSqYards ? (
                  <>
                    , ADMEASURING A TOTAL AREA OF{' '}
                    <span className="font-bold text-slate-900">
                      {typeof property.areaSqYards === 'number' ? property.areaSqYards.toFixed(2) : property.areaSqYards}
                    </span>{' '}
                    SQUARE YARDS
                    {property.areaSqMtrs ? (
                      <>
                        {' '}EQUIVALENT TO{' '}
                        <span className="font-bold text-slate-900">
                          {typeof property.areaSqMtrs === 'number' ? property.areaSqMtrs.toFixed(2) : property.areaSqMtrs}
                        </span>{' '}
                        SQUARE METERS
                      </>
                    ) : null}
                  </>
                ) : null}
                {(property.propertyType === 'House' || activeHousesList.length > 0) && (
                  activeHousesList.length > 1 ? (
                    <>
                      , HAVING PLINTH AREA OF{' '}
                      {activeHousesList.map((h, idx) => {
                        const typeName = (h.structureType?.trim() || h.plinthPrefix?.trim() || `SCHEDULE ${idx + 1}`)
                          .replace(/\s+with\s+open\s+place$/i, '')
                          .trim()
                          .toUpperCase();
                        const sqFtNum = typeof h.plinthAreaSqFt === 'number'
                          ? h.plinthAreaSqFt
                          : (parseFloat(String(h.plinthAreaSqFt)) || 0);
                        const sqFtVal = sqFtNum > 0 ? sqFtNum.toFixed(2) : (String(h.plinthAreaSqFt || '0.00').trim());
                        const isLast = idx === activeHousesList.length - 1;
                        const isSecondLast = idx === activeHousesList.length - 2;
                        const separator = isLast ? '' : (isSecondLast ? ' AND ' : ', ');
                        return (
                          <span key={h.id || idx}>
                            {typeName}: <span className="font-bold text-rose-700">{sqFtVal} SQ.FT</span>
                            {separator}
                          </span>
                        );
                      })}
                      {' '}
                      (TOTAL PLINTH AREA:{' '}
                      <span className="font-bold text-rose-700">
                        {activeHousesList
                          .reduce((sum, h) => sum + (typeof h.plinthAreaSqFt === 'number' ? h.plinthAreaSqFt : parseFloat(String(h.plinthAreaSqFt) || '0') || 0), 0)
                          .toFixed(2)}{' '}
                        SQ.FT
                      </span>
                      )
                    </>
                  ) : (property.house?.plinthAreaSqFt !== undefined && property.house?.plinthAreaSqFt !== '' && String(property.house?.plinthAreaSqFt) !== '0' && String(property.house?.plinthAreaSqFt) !== '0.00') ? (
                    <>
                      , HAVING PLINTH AREA OF{' '}
                      <span className="font-bold text-rose-700">
                        {typeof property.house.plinthAreaSqFt === 'number'
                          ? property.house.plinthAreaSqFt.toFixed(2)
                          : property.house.plinthAreaSqFt}{' '}
                        SQUARE FEETS
                      </span>
                    </>
                  ) : null
                )}
                {property.plotNo?.trim() && property.surveyNo?.trim() ? (
                  <>
                    , IN PLOT NO.<span className="font-bold text-slate-900">{property.plotNo.trim()}</span> AND SURVEY NO.<span className="font-bold text-slate-900">{property.surveyNo.trim()}</span>
                  </>
                ) : property.plotNo?.trim() ? (
                  <>
                    , IN PLOT NO.<span className="font-bold text-slate-900">{property.plotNo.trim()}</span>
                  </>
                ) : property.surveyNo?.trim() ? (
                  <>
                    , IN SURVEY NO.<span className="font-bold text-slate-900">{property.surveyNo.trim()}</span>
                  </>
                ) : null}
                {property.locality?.trim() && property.village?.trim() ? (
                  <>
                    , SITUATED AT ‘
                    <span className="font-bold text-rose-700">
                      {property.locality.trim().replace(/^['"‘“]+|['"’”]+$/g, '').toUpperCase()}
                    </span>
                    ’ LOCALITY OF{' '}
                    <span className="font-bold text-slate-900">
                      {(() => {
                        const v = property.village.trim().replace(/\s+VILLAGE$/i, '');
                        return `${v.toUpperCase()} VILLAGE`;
                      })()}
                    </span>
                  </>
                ) : property.locality?.trim() ? (
                  <>
                    , SITUATED AT ‘
                    <span className="font-bold text-rose-700">
                      {property.locality.trim().replace(/^['"‘“]+|['"’”]+$/g, '').toUpperCase()}
                    </span>
                    ’ LOCALITY
                  </>
                ) : property.village?.trim() ? (
                  <>
                    , SITUATED AT{' '}
                    <span className="font-bold text-slate-900">
                      {(() => {
                        const v = property.village.trim().replace(/\s+VILLAGE$/i, '');
                        return `${v.toUpperCase()} VILLAGE`;
                      })()}
                    </span>
                  </>
                ) : null}
                {property.mandal?.trim() ? (
                  <span className="font-bold text-slate-900">
                    , {(() => {
                      const m = property.mandal.trim().replace(/\s+MANDAL$/i, '');
                      return `${m.toUpperCase()} MANDAL`;
                    })()}
                  </span>
                ) : null}
                {property.district?.trim() ? (
                  <>
                    , DISTRICT:
                    <span className="font-bold text-slate-900">
                      {property.district.trim().toUpperCase()}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
