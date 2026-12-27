// Procedural impasto colours and stroke placement for the invasion slice.

#include "WarriorKings/WarriorKingsPaint.h"

namespace WarriorKingsPaint
{
	float Hash01(int32 Seed)
	{
		uint32 X = static_cast<uint32>(Seed) * 747796405u + 2891336453u;
		X = ((X >> ((X >> 28u) + 4u)) ^ X) * 277803737u;
		X = (X >> 22u) ^ X;
		return static_cast<float>(X & 0x00FFFFFFu) / 16777215.0f;
	}

	float HashRange(int32 Seed, float Min, float Max)
	{
		return FMath::Lerp(Min, Max, Hash01(Seed));
	}

	static FLinearColor Mix(const FLinearColor& A, const FLinearColor& B, float Alpha)
	{
		return FMath::Lerp(A, B, FMath::Clamp(Alpha, 0.0f, 1.0f));
	}

	FLinearColor SkyBand(float Height01, int32 Seed)
	{
		const FLinearColor DeepBlue(0.05f, 0.10f, 0.42f);
		const FLinearColor Purple(0.32f, 0.07f, 0.40f);
		const FLinearColor Crimson(0.78f, 0.10f, 0.08f);
		const FLinearColor Orange(0.95f, 0.38f, 0.06f);
		const FLinearColor Gold(0.98f, 0.74f, 0.16f);
		const FLinearColor Sun(1.0f, 0.92f, 0.55f);

		FLinearColor Base;
		if (Height01 > 0.72f)
		{
			Base = Mix(Purple, DeepBlue, (Height01 - 0.72f) / 0.28f);
		}
		else if (Height01 > 0.42f)
		{
			Base = Mix(Crimson, Purple, (Height01 - 0.42f) / 0.30f);
		}
		else if (Height01 > 0.18f)
		{
			Base = Mix(Orange, Crimson, (Height01 - 0.18f) / 0.24f);
		}
		else
		{
			Base = Mix(Gold, Orange, Height01 / 0.18f);
		}

		const float Jitter = HashRange(Seed, -0.08f, 0.10f);
		Base.R = FMath::Clamp(Base.R + Jitter, 0.0f, 1.0f);
		Base.G = FMath::Clamp(Base.G + Jitter * 0.45f, 0.0f, 1.0f);
		if (Hash01(Seed + 17) > 0.92f && Height01 < 0.35f)
		{
			Base = Mix(Base, Sun, 0.65f);
		}
		return Base;
	}

	FLinearColor GroundStroke(int32 Seed)
	{
		const FLinearColor Choices[] = {
			FLinearColor(0.16f, 0.46f, 0.10f),
			FLinearColor(0.28f, 0.58f, 0.12f),
			FLinearColor(0.52f, 0.50f, 0.10f),
			FLinearColor(0.62f, 0.28f, 0.08f),
			FLinearColor(0.40f, 0.18f, 0.08f),
			FLinearColor(0.72f, 0.42f, 0.10f)
		};
		const int32 Index = FMath::Clamp(static_cast<int32>(Hash01(Seed) * 6.0f), 0, 5);
		FLinearColor Color = Choices[Index];
		const float Lift = HashRange(Seed + 3, -0.05f, 0.08f);
		Color.R = FMath::Clamp(Color.R + Lift, 0.0f, 1.0f);
		Color.G = FMath::Clamp(Color.G + Lift * 0.6f, 0.0f, 1.0f);
		return Color;
	}

	FLinearColor HillBand(int32 Seed)
	{
		const FLinearColor Choices[] = {
			FLinearColor(0.14f, 0.16f, 0.40f),
			FLinearColor(0.24f, 0.10f, 0.36f),
			FLinearColor(0.10f, 0.28f, 0.34f),
			FLinearColor(0.18f, 0.34f, 0.16f)
		};
		const int32 Index = FMath::Clamp(static_cast<int32>(Hash01(Seed) * 4.0f), 0, 3);
		return Choices[Index];
	}

	FLinearColor LeafStroke(int32 Seed)
	{
		const FLinearColor Choices[] = {
			FLinearColor(0.10f, 0.42f, 0.12f),
			FLinearColor(0.22f, 0.55f, 0.10f),
			FLinearColor(0.55f, 0.48f, 0.08f),
			FLinearColor(0.70f, 0.28f, 0.06f)
		};
		const int32 Index = FMath::Clamp(static_cast<int32>(Hash01(Seed) * 4.0f), 0, 3);
		return Choices[Index];
	}

	FLinearColor MaskSwirl(int32 Seed, bool bIdia)
	{
		if (bIdia)
		{
			const FLinearColor Choices[] = {
				FLinearColor(0.85f, 0.12f, 0.10f),
				FLinearColor(0.95f, 0.45f, 0.08f),
				FLinearColor(0.20f, 0.18f, 0.70f),
				FLinearColor(0.55f, 0.10f, 0.55f)
			};
			return Choices[FMath::Clamp(static_cast<int32>(Hash01(Seed) * 4.0f), 0, 3)];
		}

		const FLinearColor Choices[] = {
			FLinearColor(0.72f, 0.42f, 0.12f),
			FLinearColor(0.55f, 0.28f, 0.10f),
			FLinearColor(0.25f, 0.22f, 0.48f),
			FLinearColor(0.80f, 0.62f, 0.18f)
		};
		return Choices[FMath::Clamp(static_cast<int32>(Hash01(Seed) * 4.0f), 0, 3)];
	}
}
