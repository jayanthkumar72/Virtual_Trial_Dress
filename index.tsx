/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {GoogleGenAI, Modality, Part} from '@google/genai';

// State to hold the base64 encoded image data
let personImage: { mimeType: string, data: string } | null = null;
let dressImage: { mimeType: string, data: string } | null = null;
let jewelleryImage: { mimeType: string, data: string } | null = null;

const ai = new GoogleGenAI({apiKey: process.env.API_KEY});

/**
 * Converts a file to a base64 encoded string.
 * @param file The file to convert.
 * @returns A promise that resolves with the base64 string and mime type.
 */
function fileToGenerativePart(file: File): Promise<{ mimeType: string, data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      // result is a data URL: "data:image/jpeg;base64,..."
      const base64Data = (reader.result as string).split(',')[1];
      if (base64Data) {
        resolve({
          mimeType: file.type,
          data: base64Data,
        });
      } else {
        reject(new Error("Failed to read file as base64."));
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

/**
 * Updates the state and preview for a given image type.
 * @param file The file uploaded by the user.
 * @param type The type of image ('person', 'dress', 'jewellery').
 * @param previewEl The <img> element to show the preview.
 */
async function handleImageUpload(file: File, type: 'person' | 'dress' | 'jewellery', previewEl: HTMLImageElement) {
  try {
    const generativePart = await fileToGenerativePart(file);
    previewEl.src = `data:${generativePart.mimeType};base64,${generativePart.data}`;
    
    switch (type) {
      case 'person':
        personImage = generativePart;
        break;
      case 'dress':
        dressImage = generativePart;
        break;
      case 'jewellery':
        jewelleryImage = generativePart;
        break;
    }
    updateGenerateButtonState();
  } catch (error) {
    console.error(`Error processing ${type} image:`, error);
    // Optionally show an error to the user
  }
}

/**
 * Enables or disables the generate button based on the current state.
 */
function updateGenerateButtonState() {
  const generateBtn = document.getElementById('generate-btn') as HTMLButtonElement;
  if (personImage && (dressImage || jewelleryImage)) {
    generateBtn.disabled = false;
  } else {
    generateBtn.disabled = true;
  }
}

/**
 * Sets the UI to a loading or finished state.
 * @param isLoading Whether the app is currently loading a response.
 */
function setLoading(isLoading: boolean) {
  const generateBtn = document.getElementById('generate-btn') as HTMLButtonElement;
  const loadingSpinner = document.getElementById('loading-spinner');
  const outputPlaceholder = document.getElementById('output-placeholder');

  generateBtn.disabled = isLoading;
  if (isLoading) {
    loadingSpinner?.classList.remove('hidden');
    outputPlaceholder?.classList.add('hidden');
    // Clear previous image
    const existingImg = document.getElementById('result-image');
    if(existingImg) existingImg.remove();
  } else {
    loadingSpinner?.classList.add('hidden');
  }
}

/**
 * Displays the generated image or an error message.
 * @param content The image part or an error string.
 */
function displayResult(content: Part | string) {
    const outputContainer = document.getElementById('output-image-container');
    if (!outputContainer) return;

    // Clear previous results (image or error messages), but leave the spinner alone.
    const existingImg = document.getElementById('result-image');
    if (existingImg) existingImg.remove();
    const existingErrors = outputContainer.querySelectorAll('p:not(#output-placeholder)');
    existingErrors.forEach(p => p.remove());

    // Always hide the placeholder when displaying a result.
    document.getElementById('output-placeholder')?.classList.add('hidden');


    if (typeof content === 'string') {
        const errorP = document.createElement('p');
        errorP.textContent = content;
        errorP.style.color = 'red';
        outputContainer.appendChild(errorP);
    } else if (content.inlineData) {
        const img = document.createElement('img');
        img.id = 'result-image';
        img.src = `data:${content.inlineData.mimeType};base64,${content.inlineData.data}`;
        img.alt = 'Generated virtual try-on image';
        outputContainer.appendChild(img);
    }
}


async function generateVirtualTryOn() {
  if (!personImage) {
    displayResult("Please upload an image of a person.");
    return;
  }
  if (!dressImage && !jewelleryImage) {
    displayResult("Please upload a dress and/or jewellery image.");
    return;
  }

  setLoading(true);

  const parts: Part[] = [{inlineData: personImage}];
  let promptText = "Place the following items on the person in the first image: ";
  
  if (dressImage) {
    parts.push({inlineData: dressImage});
    promptText += "the dress";
  }
  if (jewelleryImage) {
    parts.push({inlineData: jewelleryImage});
    promptText += dressImage ? " and the jewellery." : "the jewellery.";
  }

  parts.push({text: promptText});

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: { parts },
      config: {
          responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });
    
    const imagePart = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);

    if (imagePart) {
      displayResult(imagePart);
    } else {
      displayResult("Sorry, the model could not generate an image. Please try again.");
    }

  } catch (error) {
    console.error("Error generating content:", error);
    displayResult("An error occurred. Please check the console for details.");
  } finally {
    setLoading(false);
  }
}


/**
 * Initializes the application and sets up event listeners.
 */
function main() {
    const personUpload = document.getElementById('person-upload') as HTMLInputElement;
    const personPreview = document.getElementById('person-preview') as HTMLImageElement;
    const dressUpload = document.getElementById('dress-upload') as HTMLInputElement;
    const dressPreview = document.getElementById('dress-preview') as HTMLImageElement;
    const jewelleryUpload = document.getElementById('jewellery-upload') as HTMLInputElement;
    const jewelleryPreview = document.getElementById('jewellery-preview') as HTMLImageElement;
    const generateBtn = document.getElementById('generate-btn');

    personUpload.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) handleImageUpload(file, 'person', personPreview);
    });

    dressUpload.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) handleImageUpload(file, 'dress', dressPreview);
    });

    jewelleryUpload.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) handleImageUpload(file, 'jewellery', jewelleryPreview);
    });

    generateBtn?.addEventListener('click', generateVirtualTryOn);

    updateGenerateButtonState();
}

document.addEventListener('DOMContentLoaded', main);