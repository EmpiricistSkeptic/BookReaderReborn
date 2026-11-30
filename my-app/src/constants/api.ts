//export const BASE_URL = "https://bookreader-lht1.onrender.com/api";


import Constants from "expo-constants";

const configuredBaseUrl = Constants.expoConfig?.extra?.apiUrl;

export const BASE_URL = (
  typeof configuredBaseUrl === "string" && configuredBaseUrl.length > 0
    ? configuredBaseUrl
    : "https://bookreader-lht1.onrender.com/api"
).replace(/\/+$/, "");
