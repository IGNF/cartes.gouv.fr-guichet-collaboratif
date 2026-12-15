import { InteractionType } from "@/constants/communities/types";
import { InteractionsFuncsProps, InteractionsProps } from "@/constants/contributions/types";
import { addInteractionToMap, removeInteractionFromMap } from "@/constants/contributions/utils";
import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { useMapStore } from "@/store";
import { useRasterWorkingLayer } from "@/hooks/working-layer/useRasterWorkingLayer";

import { useEffect } from "react";

const AddOrRemoveMapControlInteraction = (props: InteractionsFuncsProps & InteractionsProps) => {
    const { map, clickedControl: activeControl, linkedObjectPick, mapWorkingLayer } = useMapStore();
    // Picking linked objects on the map suspends the active tool
    const clickedControl = linkedObjectPick ? null : activeControl;
    const { isRasterLayer } = useRasterWorkingLayer();
    // Not `props` as a dependency: it is new on every render, and rebuilding the interaction aborts a drawing in progress
    const { getInteractionByType, dragInteraction, dragInteractionFunc, splitLineInteractionFuncEnd, splitLineInteractionFuncPointer } = props;

    useEffect(() => {
        // Reports layer: select is a toolbar state only, reports are hovered/clicked through the map listeners
        const isReportSelect = clickedControl?.interaction === InteractionType.SELECT && mapWorkingLayer === REPORTS_LAYER_TYPE;
        if (isReportSelect && map) removeInteractionFromMap(InteractionType.SELECT, map);
        const shouldManageInteraction = clickedControl?.interaction && !isReportSelect;
        let didAddInteractions = false;
        let handleBoxEnd: (() => void) | undefined;

        if (shouldManageInteraction) {
            removeInteractionFromMap(clickedControl.interaction, map!);
            const clickedInteraction = getInteractionByType(clickedControl.interaction, clickedControl.target);
            addInteractionToMap(clickedInteraction, map!);

            didAddInteractions = true;

            if (clickedControl.interaction === InteractionType.SELECT && !isRasterLayer) {
                handleBoxEnd = () => dragInteractionFunc();
                map?.addInteraction(dragInteraction);
                dragInteraction.on(["boxend"], handleBoxEnd);
                dragInteraction.setActive(true);

                return () => {
                    if (didAddInteractions) {
                        removeInteractionFromMap(clickedControl.interaction, map!);
                        if (handleBoxEnd) {
                            dragInteraction.un(["boxend"], handleBoxEnd);
                        }
                        map?.removeInteraction(dragInteraction);
                        dragInteraction.setActive(false);
                    }
                };
            }
        }

        return () => {
            if (didAddInteractions && clickedControl?.interaction) {
                removeInteractionFromMap(clickedControl.interaction, map!);
                map?.un("singleclick", splitLineInteractionFuncEnd);
                map?.un("pointermove", splitLineInteractionFuncPointer);
                map?.removeInteraction(dragInteraction);
                if (handleBoxEnd) {
                    dragInteraction.un(["boxend"], handleBoxEnd);
                }
                dragInteraction.setActive(false);
            }
        };
    }, [
        clickedControl,
        map,
        mapWorkingLayer,
        isRasterLayer,
        getInteractionByType,
        dragInteraction,
        dragInteractionFunc,
        splitLineInteractionFuncEnd,
        splitLineInteractionFuncPointer,
    ]);
    return null;
};

export default AddOrRemoveMapControlInteraction;
