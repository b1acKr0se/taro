/** Stand-in for `@getpaseo/plugin/client/ui`. */
import { Text, View } from "react-native";

export function SidebarRow({ title }: { title?: string }) {
  return (
    <View>
      <Text>{title}</Text>
    </View>
  );
}
