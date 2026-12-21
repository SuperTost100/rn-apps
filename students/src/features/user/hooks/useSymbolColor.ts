import { useTheme } from '@polito/lib/ui';
import { StudentCareerState } from '@polito/student-api-client';

export const useSymbolColor = (symbol?: StudentCareerState) => {
  const { dark, colors } = useTheme();

  if (!symbol?.color) {
    return colors.secondaryText;
  }

  return dark ? symbol.color.dark : symbol.color.light;
};
