import {
    Apple,
    BatteryMedium,
    Heart,
    Leaf,
    Moon,
    PersonStanding,
    Sprout,
    type LucideProps,
} from 'lucide-react';

const icons = {
    rest: Moon,
    feelings: Heart,
    pressure: Leaf,
    energy: BatteryMedium,
    movement: PersonStanding,
    'food-drinks': Apple,
    access: Sprout,
};

export function CategoryIcon({ id, ...props }: LucideProps & { id: string }) {
    const Icon = icons[id as keyof typeof icons] || Leaf;
    return <Icon aria-hidden="true" strokeWidth={1.5} {...props} />;
}
