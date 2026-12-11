import { Style } from "ol/style";
import ImageStyle from "ol/style/Image";
import { FeatureTypeStyleItem } from "./communities/types";
import { getCircleStyle, getLineOrPolygonStyle, getRegularShapeStyle, strokeLineDash } from "./styles";
import { FlatStyle } from "ol/style/flat";

interface OLImageStyleInternal extends ImageStyle {
    draw_(renderOptions: Record<string, unknown>, context: CanvasRenderingContext2D, pixelRatio: number): void;
    load(): void;
    render(): void;
    renderOptions_: Record<string, unknown>;
    createRenderOptions(): Record<string, unknown>;
}

export const getRawWellKnownNames = (newStyle: FeatureTypeStyleItem): FlatStyle | undefined => {
    switch (newStyle?.type) {
        case "circle":
            return {
                "circle-radius": newStyle?.pointRadius ?? 6,
                "circle-stroke-width": newStyle.strokeWidth,
                "circle-stroke-color": newStyle.strokeColor,
                "circle-fill-color": newStyle.fillColor,
                "circle-scale": 1,
            };
        case "triangle":
            return {
                "shape-radius": newStyle?.pointRadius ?? 4,
                "shape-points": 3,
                "shape-stroke-width": newStyle.strokeWidth,
                "shape-stroke-color": newStyle.strokeColor,
                "shape-fill-color": newStyle.fillColor,
                "shape-scale": 1,
                "shape-radius2": newStyle?.pointRadius / 2,
                "shape-angle": 0,
            };
        case "star":
            return {
                "shape-radius": newStyle?.pointRadius ?? 10,
                "shape-points": 5,
                "shape-stroke-width": newStyle.strokeWidth,
                "shape-stroke-color": newStyle.strokeColor,
                "shape-fill-color": newStyle.fillColor,
                "shape-scale": 1,
                "shape-radius2": newStyle?.pointRadius / 2,
                "shape-angle": 0,
            };
        case "square":
            return {
                "shape-radius": newStyle?.pointRadius ?? 4,
                "shape-points": 4,
                "shape-stroke-width": newStyle.strokeWidth,
                "shape-stroke-color": newStyle.strokeColor,
                "shape-fill-color": newStyle.fillColor,
                "shape-scale": 1,
                "shape-angle": Math.PI / 4,
            };
        case "cross":
            return {
                "shape-radius": newStyle?.pointRadius ?? 4,
                "shape-points": 4,
                "shape-stroke-width": newStyle.strokeWidth,
                "shape-stroke-color": newStyle.strokeColor,
                "shape-fill-color": newStyle.fillColor,
                "shape-scale": 1,
                "shape-radius2": 0,
                "shape-angle": Math.PI / 4,
            };
        case "x":
            return {
                "shape-radius": newStyle?.pointRadius,
                "shape-points": 4,
                "shape-stroke-width": newStyle?.strokeWidth,
                "shape-stroke-color": newStyle.strokeColor,
                "shape-fill-color": newStyle.fillColor,
                "shape-scale": 1.2,
                "shape-radius2": 0,
                "shape-angle": Math.PI / 4,
                "shape-stroke-line-cap": "butt",
                "shape-stroke-line-dash": strokeLineDash(newStyle),
            };
    }
};

export const getShapeStyle = (shapeProps: FeatureTypeStyleItem) => {
    const type = shapeProps?.type;
    const featureType = shapeProps.featureType;
    if (featureType === "line" || featureType === "polygon") {
        return getLineOrPolygonStyle(shapeProps);
    }
    if (type === "circle") {
        return getCircleStyle(shapeProps);
    }
    let points = 5;
    let radius2: number | undefined = shapeProps.pointRadius / 2;
    let angle = 0;
    switch (type) {
        case "square":
            points = 4;
            radius2 = undefined;
            angle = Math.PI / 4;
            break;
        case "triangle":
            points = 3;
            break;
        case "cross":
            points = 4;
            radius2 = 0;
            break;
        case "x":
            points = 4;
            radius2 = 0;
            angle = Math.PI / 4;
            break;
    }
    return getRegularShapeStyle({ shapeProps, points, radius2, angle });
};

export const getShapeImage = (style: Style, shapeProps: FeatureTypeStyleItem, size: number = 32) => {
    let shapeStyle = style;

    if (shapeProps.featureType === "polygon") {
        shapeStyle = getRegularShapeStyle({ shapeProps, points: 4, angle: Math.PI / 4, radius: 10 });
    } else if (shapeProps.featureType === "line") {
        shapeStyle = getRegularShapeStyle({ shapeProps, points: 2, angle: Math.PI / 2, radius: 10 });
    }

    const imageStyle = shapeStyle.getImage() as OLImageStyleInternal;
    const img = document.createElement("img");
    img.width = shapeProps.pointRadius ?? 50;
    img.height = shapeProps.pointRadius ?? 50;

    if (imageStyle && typeof imageStyle.draw_ === "function") {
        const renderOptions = imageStyle.renderOptions_ ?? imageStyle.createRenderOptions?.();
        const shapeSize = (renderOptions?.size as number) ?? size;
        const canvas = document.createElement("canvas");
        canvas.width = shapeSize;
        canvas.height = shapeSize;
        const ctx = canvas.getContext("2d")!;
        //hardly use draw as it seems to correctly trigger render
        try {
            imageStyle.draw_(renderOptions, ctx, 1);
        } catch {
            /* fall through */
        }
        img.src = canvas.toDataURL();
        return img;
    }

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx?.translate(size / 2, size / 2);
    if (imageStyle && "getImage" in imageStyle) {
        if (typeof imageStyle.load === "function") imageStyle.load();
        const imgEl = [1, 2, window.devicePixelRatio || 1, 3]
            .map((r) => imageStyle.getImage(r) as CanvasImageSource | null)
            .find((el) => {
                if (!el) return false;
                if (!(el instanceof HTMLCanvasElement)) return true;
                const p = el.getContext("2d")?.getImageData(el.width / 2, el.height / 2, 1, 1).data;
                return p && p[3] > 0;
            });
        if (imgEl) ctx?.drawImage(imgEl, -size / 2, -size / 2, size, size);
    }
    img.src = canvas.toDataURL();
    return img;
};

export default function getWellKnownNames(shapeProps: FeatureTypeStyleItem) {
    const style = getShapeStyle(shapeProps);
    const image = getShapeImage(style, shapeProps);
    return [style, image];
}
