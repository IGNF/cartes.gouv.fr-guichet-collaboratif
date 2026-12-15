import { InteractionType } from "@/constants/communities/types";
import { InteractionsFuncsProps, InteractionsProps } from "@/constants/contributions/types";
import { addInteractionToMap, removeInteractionFromMap } from "@/constants/contributions/utils";
import { useMapStore } from "@/store";
import { useRasterWorkingLayer } from "@/hooks/working-layer/useRasterWorkingLayer";

import { useEffect } from "react";

const AddOrRemoveMapControlInteraction = (props: InteractionsFuncsProps & InteractionsProps) => {
    const { map, clickedControl: activeControl, linkedObjectPick } = useMapStore();
    // Picking linked objects on the map suspends the active tool
    const clickedControl = linkedObjectPick ? null : activeControl;
    const { isRasterLayer } = useRasterWorkingLayer();
    // Not `props` as a dependency: it is new on every render, and rebuilding the interaction aborts a drawing in progress
    const { getInteractionByType, dragInteraction, dragInteractionFunc, splitLineInteractionFuncEnd, splitLineInteractionFuncPointer } = props;

    useEffect(() => {
        const shouldManageInteraction = clickedControl?.interaction;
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
