import { InteractionType } from "@/constants/communities/types";
import { InteractionsFuncsProps, InteractionsProps } from "@/constants/contributions/types";
import { addInteractionToMap, removeInteractionFromMap } from "@/constants/contributions/utils";
import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { useMapStore } from "@/store";
import { useRasterWorkingLayer } from "@/hooks/working-layer/useRasterWorkingLayer";

import { useEffect } from "react";

const AddOrRemoveMapControlInteraction = (props: InteractionsFuncsProps & InteractionsProps) => {
    const { map, clickedControl, mapWorkingLayer } = useMapStore();
    const { isRasterLayer } = useRasterWorkingLayer();

    useEffect(() => {
        // Reports layer: select is a toolbar state only, reports are hovered/clicked through the map listeners
        const isReportSelect = clickedControl?.interaction === InteractionType.SELECT && mapWorkingLayer === REPORTS_LAYER_TYPE;
        if (isReportSelect && map) removeInteractionFromMap(InteractionType.SELECT, map);
        const shouldManageInteraction = clickedControl?.interaction && !isReportSelect;
        let didAddInteractions = false;
        let handleBoxEnd: (() => void) | undefined;

        if (shouldManageInteraction) {
            removeInteractionFromMap(clickedControl.interaction, map!);
            const clickedInteraction = props.getInteractionByType(clickedControl.interaction, clickedControl.target);
            addInteractionToMap(clickedInteraction, map!);

            didAddInteractions = true;

            if (clickedControl.interaction === InteractionType.SELECT && !isRasterLayer) {
                handleBoxEnd = () => props.dragInteractionFunc();
                map?.addInteraction(props.dragInteraction);
                props.dragInteraction.on(["boxend"], handleBoxEnd);
                props.dragInteraction.setActive(true);

                return () => {
                    if (didAddInteractions) {
                        removeInteractionFromMap(clickedControl.interaction, map!);
                        if (handleBoxEnd) {
                            props.dragInteraction.un(["boxend"], handleBoxEnd);
                        }
                        map?.removeInteraction(props.dragInteraction);
                        props.dragInteraction.setActive(false);
                    }
                };
            }
        }

        return () => {
            if (didAddInteractions && clickedControl?.interaction) {
                removeInteractionFromMap(clickedControl.interaction, map!);
                map?.un("singleclick", props.splitLineInteractionFuncEnd);
                map?.un("pointermove", props.splitLineInteractionFuncPointer);
                map?.removeInteraction(props.dragInteraction);
                if (handleBoxEnd) {
                    props.dragInteraction.un(["boxend"], handleBoxEnd);
                }
                props.dragInteraction.setActive(false);
            }
        };
    }, [clickedControl, map, mapWorkingLayer, isRasterLayer, props]);
    return null;
};

export default AddOrRemoveMapControlInteraction;
