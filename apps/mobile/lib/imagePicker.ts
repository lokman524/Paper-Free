import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";

export interface PickedImage {
  uri: string;
  mimeType: string;
  fileSize?: number;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * Pick an image on any platform.
 *
 * Web uses a plain file input + object URL instead of expo-image-picker's
 * FileReader implementation. FileReader can reject on large camera-roll files,
 * and expo-image-picker's web bridge does not propagate that rejection (it
 * becomes an uncaught error). An object URL avoids reading the whole file into
 * memory and gives us proper error handling.
 */
export async function pickImage(options?: {
  allowsEditing?: boolean;
  aspect?: [number, number];
}): Promise<PickedImage | null> {
  if (Platform.OS === "web") {
    return pickImageWeb();
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Photo access was denied. Allow photo access in your device settings to choose a photo."
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: options?.allowsEditing ?? false,
    aspect: options?.aspect,
    quality: 0.7,
  });

  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
    throw new Error("Please choose an image smaller than 8 MB.");
  }

  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? "image/jpeg",
    fileSize: asset.fileSize,
  };
}

function pickImageWeb(): Promise<PickedImage | null> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Image selection is not available in this environment."));
      return;
    }

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.style.display = "none";
    document.body.appendChild(input);

    let settled = false;

    const cleanup = () => {
      input.remove();
      window.removeEventListener("focus", onWindowFocus);
    };

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };

    const onChange = () => {
      const file = input.files?.[0];
      if (!file) {
        finish(() => resolve(null));
        return;
      }
      if (!file.type.startsWith("image/")) {
        finish(() => reject(new Error("Please choose an image file.")));
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        finish(() => reject(new Error("Please choose an image smaller than 8 MB.")));
        return;
      }

      // Object URLs let the browser stream the file instead of converting the
      // whole image to a base64 data URL.
      const uri = URL.createObjectURL(file);
      finish(() => resolve({ uri, mimeType: file.type || "image/jpeg", fileSize: file.size }));
    };

    // When the native file picker is cancelled, the window regains focus but
    // no `change` event fires. Resolve as cancelled in that case.
    const onWindowFocus = () => {
      window.setTimeout(() => {
        if (!settled) finish(() => resolve(null));
      }, 400);
    };

    input.addEventListener("change", onChange);
    window.addEventListener("focus", onWindowFocus);

    input.click();
  });
}
