import { FeatureTypeColumn } from "@/constants/communities/types";
import { Contribution, ContributionType, FeatureTypeMode } from "@/constants/contributions/types";
import { SearchResultItem } from "@/constants/savedSearches/types";
import { getFeatureBackendId } from "@/constants/contributions/utils";
import { Feature } from "ol";
import { create } from "zustand";

interface ContributionStore {
    contributions: Contribution[];
    isReviewContribution: boolean;
    contrToCancel: Contribution[];
    featureTypeMode: FeatureTypeMode;
    isModifying: boolean;
    selectedObjects: Feature[];
    columnsToModify: FeatureTypeColumn[];
    searchResult: SearchResultItem[];
    searchItemToDelete: Feature | null;
    pendingFeatureFormValidator: (() => boolean) | null;
    setPendingFeatureFormValidator: (validator: (() => boolean) | null) => void;
    /** Number of automatic field computations in progress: the contributions must not be saved meanwhile */
    pendingAutomaticComputations: number;
    beginAutomaticComputation: () => void;
    endAutomaticComputation: () => void;
    getCreateContributions: () => Contribution[];
    setContributions: (contributions: Contribution[]) => void;
    setReviewContribution: (isReview: boolean) => void;
    setContrToCancel: (contributions: Contribution[]) => void;
    saveContribution: (feat: Feature, type: ContributionType, initialFeat: Feature | null, mapWorkingLayer: string) => void;
    saveCreateContributions: (features: Feature[], mapWorkingLayer: string) => void;
    setIsModifying: (isModifying: boolean) => void;
    setFeatureTypeMode: (mode: FeatureTypeMode) => void;
    setSelectedObjects: (objects: Feature[]) => void;
    setColumnsToModify: (columns: FeatureTypeColumn[]) => void;
    searchResultPage: number;
    setSearchResultPage: (page: number) => void;
    setSearchResult: (result: SearchResultItem[]) => void;
    setSearchItemToDelete: (item: Feature | null) => void;
}

export const useContributionStore = create<ContributionStore>((set, get) => ({
    contributions: [],
    isReviewContribution: false,
    contrToCancel: [],
    featureTypeMode: FeatureTypeMode.VIEW,
    isModifying: false,
    selectedObjects: [],
    columnsToModify: [],
    searchResult: [],
    searchItemToDelete: null,
    pendingFeatureFormValidator: null,
    setPendingFeatureFormValidator: (validator) => set({ pendingFeatureFormValidator: validator }),
    pendingAutomaticComputations: 0,
    beginAutomaticComputation: () => set((state) => ({ pendingAutomaticComputations: state.pendingAutomaticComputations + 1 })),
    endAutomaticComputation: () => set((state) => ({ pendingAutomaticComputations: Math.max(0, state.pendingAutomaticComputations - 1) })),
    getCreateContributions: () => get().contributions.filter((contribution) => contribution.type === ContributionType.CREATE),
    setContributions: (contributions) => set({ contributions }),
    setReviewContribution: (isReview) => set({ isReviewContribution: isReview }),
    setContrToCancel: (contributions) => set({ contrToCancel: contributions }),
    setIsModifying: (isModifying) => set({ isModifying }),
    setFeatureTypeMode: (mode) => set({ featureTypeMode: mode }),
    setSelectedObjects: (objects) => set({ selectedObjects: objects }),
    setColumnsToModify: (columns) => set({ columnsToModify: columns }),
    searchResultPage: 1,
    setSearchResultPage: (page) => set({ searchResultPage: page }),
    setSearchResult: (result) => set({ searchResult: result, searchResultPage: 1 }),
    setSearchItemToDelete: (item) => set({ searchItemToDelete: item }),
    saveContribution: (feat, type, initialFeat, mapWorkingLayer) => {
        if (!feat) return;
        const { contributions, setContributions } = get();

        const featBackendId = getFeatureBackendId(feat);
        const contrExist = contributions.find(
            (contr) =>
                contr.feature === feat ||
                (featBackendId !== undefined && contr.layer === mapWorkingLayer && getFeatureBackendId(contr.feature) === featBackendId)
        );

        const newContr: Contribution = {
            feature: feat,
            initialFeature: initialFeat ?? feat?.clone(),
            layer: mapWorkingLayer,
            type,
        };

        let newContributions = [...contributions, newContr];

        if (contrExist) {
            newContr.initialFeature = contrExist.initialFeature;
            newContributions = [...contributions.filter((contr) => contr.feature !== contrExist.feature), newContr];
            if (contrExist.type === ContributionType.CREATE) {
                if (type === ContributionType.DELETE) {
                    newContributions = [...contributions.filter((contr) => contr.feature !== newContr.feature)];
                }
                if (type === ContributionType.MODIFY) {
                    newContr.type = ContributionType.CREATE;
                    newContributions = [...contributions.filter((contr) => contr.feature !== contrExist.feature), newContr];
                }
            }
            if (type === ContributionType.MODIFY) {
                newContributions = [...contributions.filter((contr) => contr.feature !== contrExist.feature), newContr];
            }
        }
        setContributions(newContributions);
    },
    saveCreateContributions: (features, mapWorkingLayer) => {
        let contributions = get().contributions;
        features.forEach((feat) => {
            const featBackendId = getFeatureBackendId(feat);
            const contrExist = contributions.find(
                (contr) =>
                    contr.feature === feat ||
                    (featBackendId !== undefined && contr.layer === mapWorkingLayer && getFeatureBackendId(contr.feature) === featBackendId)
            );
            const newContr: Contribution = {
                feature: feat,
                initialFeature: contrExist ? contrExist.initialFeature : feat.clone(),
                layer: mapWorkingLayer,
                type: ContributionType.CREATE,
            };
            contributions = contrExist ? [...contributions.filter((contr) => contr.feature !== contrExist.feature), newContr] : [...contributions, newContr];
        });
        set({ contributions });
    },
}));
