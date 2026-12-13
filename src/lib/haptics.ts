const vibrate = (ms: number) => () => {
    navigator.vibrate?.(ms);
};

export const hapticLight = vibrate(30);
export const hapticMedium = vibrate(50);
export const hapticSuccess = vibrate(40);
