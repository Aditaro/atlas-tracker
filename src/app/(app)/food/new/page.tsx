import { FoodForm } from "@/components/food/food-form";
import { ModuleHeader } from "@/components/module-scaffold";

export const metadata = { title: "Add a food" };

export default function NewFoodPage() {
  return (
    <div>
      <ModuleHeader
        module="food"
        title="Add a food"
        back={{ href: "/food/foods", label: "My foods" }}
      />
      <FoodForm />
    </div>
  );
}
