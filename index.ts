// Фоновая задача уведомлений должна быть определена до запуска приложения:
// Android может поднять JS без UI только ради неё (ответ из закрытого приложения).
import "./src/notifications/backgroundTask";
import "expo-router/entry";
