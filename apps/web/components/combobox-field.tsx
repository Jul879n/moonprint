"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

export interface ComboboxFieldOption {
  value: string;
  label: string;
}

/** Combobox con búsqueda que participa en formularios nativos vía `name`. */
export function ComboboxField({
  name,
  id,
  items,
  defaultValue,
  placeholder,
  onValueChange,
}: {
  name: string;
  id: string;
  items: ComboboxFieldOption[];
  defaultValue?: string;
  placeholder?: string;
  onValueChange?: (value: string | undefined) => void;
}) {
  return (
    <Combobox
      name={name}
      items={items}
      itemToStringLabel={(item: ComboboxFieldOption) => item.label}
      itemToStringValue={(item: ComboboxFieldOption) => item.value}
      isItemEqualToValue={(a: ComboboxFieldOption, b: ComboboxFieldOption) => a.value === b.value}
      defaultValue={items.find((i) => i.value === defaultValue)}
      onValueChange={onValueChange && ((item: ComboboxFieldOption | null) => onValueChange(item?.value))}
    >
      <ComboboxInput id={id} placeholder={placeholder} />
      <ComboboxContent>
        <ComboboxEmpty>Sin resultados.</ComboboxEmpty>
        <ComboboxList>
          {(item: ComboboxFieldOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
