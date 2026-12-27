// Runtime blockout of Benin City for the invasion slice.

#include "WarriorKings/WarriorKingsCity.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/LightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TextRenderActor.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "WarriorKings/WarriorKingsBlades.h"
#include "ProceduralMeshComponent.h"
#include "WarriorKings/WarriorKingsBats.h"
#include "WarriorKings/WarriorKingsPaint.h"
#include "WarriorKings/WarriorKingsStrokeBatch.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsCity)

void UWarriorKingsCity::Build(UWorld* InWorld, const FVector& InOrigin)
{
	World = InWorld;
	Origin = InOrigin;
	if (World == nullptr)
	{
		return;
	}

	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	StrokeMesh = Cube;
	if (Cube == nullptr)
	{
		return;
	}

	const FLinearColor Earth(0.34f, 0.28f, 0.10f);
	const FLinearColor Wall(0.64f, 0.22f, 0.09f);
	const FLinearColor Street(0.70f, 0.40f, 0.16f);
	const FLinearColor House(0.60f, 0.26f, 0.12f);
	const FLinearColor Moat(0.06f, 0.22f, 0.38f);
	const FLinearColor Palace(0.50f, 0.14f, 0.08f);
	const FLinearColor Bronze(0.62f, 0.40f, 0.12f);
	const FLinearColor Coral(0.82f, 0.20f, 0.10f);

	// Ground and the straight main streets. The painted strokes sit on top of this collision floor.
	SpawnMesh(Cube, Origin + FVector(0.0f, 0.0f, -50.0f), FRotator::ZeroRotator, FVector(340.0f, 340.0f, 1.0f), Earth, true);
	SpawnMesh(Cube, Origin + FVector(0.0f, -400.0f, 4.0f), FRotator::ZeroRotator, FVector(8.0f, 92.0f, 0.08f), Street, false);
	SpawnMesh(Cube, Origin + FVector(0.0f, 200.0f, 4.0f), FRotator::ZeroRotator, FVector(70.0f, 8.0f, 0.08f), Street, false);
	SpawnMesh(Cube, Origin + FVector(-1800.0f, -400.0f, 4.0f), FRotator::ZeroRotator, FVector(6.0f, 70.0f, 0.08f), Street, false);
	SpawnMesh(Cube, Origin + FVector(1800.0f, -400.0f, 4.0f), FRotator::ZeroRotator, FVector(6.0f, 70.0f, 0.08f), Street, false);

	// Outer moat, with a causeway left open at the south gate.
	SpawnMesh(Cube, Origin + FVector(0.0f, 6200.0f, -20.0f), FRotator::ZeroRotator, FVector(130.0f, 10.0f, 0.4f), Moat, false);
	SpawnMesh(Cube, Origin + FVector(-6200.0f, 0.0f, -20.0f), FRotator::ZeroRotator, FVector(10.0f, 130.0f, 0.4f), Moat, false);
	SpawnMesh(Cube, Origin + FVector(6200.0f, 0.0f, -20.0f), FRotator::ZeroRotator, FVector(10.0f, 130.0f, 0.4f), Moat, false);
	SpawnMesh(Cube, Origin + FVector(-3400.0f, -6200.0f, -20.0f), FRotator::ZeroRotator, FVector(58.0f, 10.0f, 0.4f), Moat, false);
	SpawnMesh(Cube, Origin + FVector(3400.0f, -6200.0f, -20.0f), FRotator::ZeroRotator, FVector(58.0f, 10.0f, 0.4f), Moat, false);

	// Earth walls. The south wall opens at the gate.
	const float WallZ = 400.0f;
	SpawnMesh(Cube, Origin + FVector(0.0f, 5000.0f, WallZ), FRotator::ZeroRotator, FVector(104.0f, 4.0f, 8.0f), Wall, true);
	SpawnMesh(Cube, Origin + FVector(-5000.0f, 0.0f, WallZ), FRotator::ZeroRotator, FVector(4.0f, 104.0f, 8.0f), Wall, true);
	SpawnMesh(Cube, Origin + FVector(5000.0f, 0.0f, WallZ), FRotator::ZeroRotator, FVector(4.0f, 104.0f, 8.0f), Wall, true);
	SpawnMesh(Cube, Origin + FVector(-2800.0f, -5000.0f, WallZ), FRotator::ZeroRotator, FVector(48.0f, 4.0f, 8.0f), Wall, true);
	SpawnMesh(Cube, Origin + FVector(2800.0f, -5000.0f, WallZ), FRotator::ZeroRotator, FVector(48.0f, 4.0f, 8.0f), Wall, true);

	// Gate towers and a timber lintel over the south gate.
	if (Cylinder != nullptr)
	{
		SpawnMesh(Cylinder, Origin + FVector(-700.0f, -5000.0f, 500.0f), FRotator::ZeroRotator, FVector(5.0f, 5.0f, 10.0f), Wall, true);
		SpawnMesh(Cylinder, Origin + FVector(700.0f, -5000.0f, 500.0f), FRotator::ZeroRotator, FVector(5.0f, 5.0f, 10.0f), Wall, true);
	}
	SpawnMesh(Cube, Origin + FVector(0.0f, -5000.0f, 860.0f), FRotator::ZeroRotator, FVector(16.0f, 4.5f, 1.6f), Bronze, true);

	// Compound blocks between the straight streets.
	for (int32 Row = 0; Row < 4; ++Row)
	{
		for (int32 Col = 0; Col < 4; ++Col)
		{
			const float X = -2700.0f + Col * 1800.0f;
			const float Y = -3200.0f + Row * 1400.0f;
			if (FMath::Abs(X) < 700.0f && Y < 400.0f)
			{
				continue;
			}
			SpawnMesh(Cube, Origin + FVector(X, Y, 180.0f), FRotator::ZeroRotator, FVector(8.0f, 7.0f, 3.6f), House, true);
		}
	}

	// Palace courtyard and hall at the inner end of the main street.
	SpawnMesh(Cube, Origin + FVector(0.0f, 2800.0f, 20.0f), FRotator::ZeroRotator, FVector(36.0f, 28.0f, 0.4f), Street, true);
	SpawnMesh(Cube, Origin + FVector(0.0f, 3400.0f, 420.0f), FRotator::ZeroRotator, FVector(22.0f, 14.0f, 8.0f), Palace, true);
	SpawnMesh(Cube, Origin + FVector(-1400.0f, 3000.0f, 260.0f), FRotator::ZeroRotator, FVector(8.0f, 10.0f, 5.0f), Palace, true);
	SpawnMesh(Cube, Origin + FVector(1400.0f, 3000.0f, 260.0f), FRotator::ZeroRotator, FVector(8.0f, 10.0f, 5.0f), Palace, true);
	SpawnMesh(Cube, Origin + FVector(0.0f, 3400.0f, 860.0f), FRotator::ZeroRotator, FVector(24.0f, 16.0f, 0.8f), Coral, true);
	if (Cylinder != nullptr)
	{
		SpawnMesh(Cylinder, Origin + FVector(-900.0f, 2500.0f, 220.0f), FRotator::ZeroRotator, FVector(1.4f, 1.4f, 4.4f), Bronze, true);
		SpawnMesh(Cylinder, Origin + FVector(900.0f, 2500.0f, 220.0f), FRotator::ZeroRotator, FVector(1.4f, 1.4f, 4.4f), Bronze, true);
	}

	// The eben, the leaf-shaped ceremonial blade, is displayed in the palace courtyard.
	{
		FActorSpawnParameters EbenParams;
		EbenParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (AActor* Display = World->SpawnActor<AActor>(Origin + FVector(220.0f, 2480.0f, 40.0f), FRotator(0.0f, 180.0f, 0.0f), EbenParams))
		{
			USceneComponent* Root = NewObject<USceneComponent>(Display);
			Display->SetRootComponent(Root);
			Root->RegisterComponent();
			if (WarriorKingsBlades::AttachEben(Display, Root, FVector::ZeroVector, FRotator(0.0f, 180.0f, 0.0f), 1.6f) == nullptr)
			{
				TArray<TObjectPtr<UStaticMeshComponent>> DisplayPieces;
				WarriorKingsBlades::BuildEben(Display, Root, DisplayPieces);
				Display->SetActorScale3D(FVector(1.6f));
			}
			SpawnedActors.Add(Display);
			SpawnLabel(TEXT("Eben"), Origin + FVector(220.0f, 2480.0f, 220.0f), FColor(230, 200, 120));
		}
	}

	SpawnLabel(TEXT("South Gate"), Origin + FVector(0.0f, -4700.0f, 1100.0f), FColor(230, 190, 120));
	SpawnLabel(TEXT("Palace of the Oba"), Origin + FVector(0.0f, 3400.0f, 1100.0f), FColor(240, 210, 150));
	SpawnLabel(TEXT("Benin City"), Origin + FVector(0.0f, -200.0f, 900.0f), FColor(220, 170, 110));

	BuildPaintedSurroundings();
	BuildMaskMood();
	SpawnLighting();

	FActorSpawnParameters BatParams;
	BatParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	if (AWarriorKingsBatFlock* Flock = World->SpawnActor<AWarriorKingsBatFlock>(Origin, FRotator::ZeroRotator, BatParams))
	{
		Flock->Build(Origin);
		SpawnedActors.Add(Flock);
	}
}

FVector UWarriorKingsCity::GetPlayerStart() const
{
	return Origin + FVector(0.0f, -3600.0f, 120.0f);
}

FVector UWarriorKingsCity::GetWarriorMaskLocation() const
{
	return Origin + FVector(280.0f, -3300.0f, 90.0f);
}

FVector UWarriorKingsCity::GetIdiaMaskLocation() const
{
	return Origin + FVector(0.0f, 2500.0f, 110.0f);
}

FVector UWarriorKingsCity::GetWaveOneSpawn(int32 Index) const
{
	const float X = -450.0f + static_cast<float>(Index) * 300.0f;
	return Origin + FVector(X, -6400.0f, 60.0f);
}

FVector UWarriorKingsCity::GetWaveTwoSpawn(int32 Index) const
{
	const float X = -1200.0f + static_cast<float>(Index) * 300.0f;
	const float Y = -6600.0f - static_cast<float>(Index % 3) * 180.0f;
	return Origin + FVector(X, Y, 60.0f);
}

FVector UWarriorKingsCity::GetCannonSpawn() const
{
	return Origin + FVector(0.0f, -7200.0f, 40.0f);
}

AActor* UWarriorKingsCity::SpawnMesh(UStaticMesh* Mesh, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color, bool bCollision)
{
	if (World == nullptr || Mesh == nullptr)
	{
		return nullptr;
	}

	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	AStaticMeshActor* Actor = World->SpawnActor<AStaticMeshActor>(Location, Rotation, Params);
	if (Actor == nullptr)
	{
		return nullptr;
	}

	UStaticMeshComponent* Component = Actor->GetStaticMeshComponent();
	Component->SetMobility(EComponentMobility::Movable);
	Component->SetStaticMesh(Mesh);
	Component->SetWorldScale3D(Scale);
	Component->SetCollisionEnabled(bCollision ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
	if (bCollision)
	{
		Component->SetCollisionProfileName(TEXT("BlockAll"));
	}

	if (UMaterialInterface* Base = GetBaseMaterial())
	{
		UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, Actor);
		if (Mid != nullptr)
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			Component->SetMaterial(0, Mid);
		}
	}

	SpawnedActors.Add(Actor);
	return Actor;
}

void UWarriorKingsCity::SpawnStroke(const FVector& Location, const FRotator& Rotation, float Length, float Width, float Height, const FLinearColor& Color)
{
	AddBatchedMesh(StrokeMesh, Location, Rotation, FVector(Length / 100.0f, Width / 100.0f, Height / 100.0f), Color);
}

void UWarriorKingsCity::EnsureStrokeBatch()
{
	if (StrokeBatch != nullptr || World == nullptr)
	{
		return;
	}

	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	StrokeBatch = World->SpawnActor<AWarriorKingsStrokeBatch>(Origin, FRotator::ZeroRotator, Params);
	if (StrokeBatch != nullptr)
	{
		SpawnedActors.Add(StrokeBatch);
	}
}

void UWarriorKingsCity::AddBatchedMesh(UStaticMesh* Mesh, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color)
{
	EnsureStrokeBatch();
	if (StrokeBatch == nullptr)
	{
		return;
	}

	StrokeBatch->AddStroke(Mesh, FTransform(Rotation, Location, Scale), Color);
}

void UWarriorKingsCity::BuildPaintedSurroundings()
{
	if (StrokeMesh == nullptr)
	{
		return;
	}

	// Painted sky: irregular stroke bands around the city, deep blue and purple above, red and gold at the horizon.
	const float SkyRadius = 19000.0f;
	for (int32 Pass = 0; Pass < 2; ++Pass)
	{
		for (int32 Band = 0; Band < 16; ++Band)
		{
			const float Height01 = static_cast<float>(Band) / 15.0f;
			const float Height = 200.0f + Height01 * 9800.0f + static_cast<float>(Pass) * 220.0f;
			const int32 Count = 44 + (Band % 4);
			for (int32 Index = 0; Index < Count; ++Index)
			{
				const int32 Seed = 1000 + Pass * 4000 + Band * 80 + Index;
				const float Angle = ((static_cast<float>(Index) + 0.5f * static_cast<float>(Pass)) / static_cast<float>(Count)) * 2.0f * PI
					+ WarriorKingsPaint::HashRange(Seed, -0.04f, 0.04f);
				const float Radius = SkyRadius + WarriorKingsPaint::HashRange(Seed + 1, -500.0f, 700.0f) + static_cast<float>(Pass) * 180.0f;
				const FVector Location = Origin + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, Height + WarriorKingsPaint::HashRange(Seed + 2, -140.0f, 140.0f));
				const FRotator Rotation(WarriorKingsPaint::HashRange(Seed + 3, -10.0f, 10.0f), FMath::RadiansToDegrees(Angle) + 90.0f, WarriorKingsPaint::HashRange(Seed + 4, -14.0f, 14.0f));
				const float Length = WarriorKingsPaint::HashRange(Seed + 5, 3400.0f, 5200.0f);
				SpawnStroke(Location, Rotation, Length, WarriorKingsPaint::HashRange(Seed + 7, 360.0f, 640.0f), WarriorKingsPaint::HashRange(Seed + 6, 520.0f, 860.0f), WarriorKingsPaint::SkyBand(Height01, Seed));
			}
		}
	}

	// Distant hills beyond the moat, in blue, purple, and deep green.
	for (int32 Index = 0; Index < 28; ++Index)
	{
		const int32 Seed = 3000 + Index;
		const float Angle = WarriorKingsPaint::HashRange(Seed, 0.0f, 2.0f * PI);
		const float Radius = WarriorKingsPaint::HashRange(Seed + 1, 10500.0f, 14500.0f);
		const float Height = WarriorKingsPaint::HashRange(Seed + 2, 280.0f, 900.0f);
		const FVector Location = Origin + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, Height * 0.35f);
		AddBatchedMesh(StrokeMesh, Location, FRotator(0.0f, WarriorKingsPaint::HashRange(Seed + 3, 0.0f, 180.0f), 0.0f), FVector(WarriorKingsPaint::HashRange(Seed + 4, 18.0f, 34.0f), WarriorKingsPaint::HashRange(Seed + 5, 8.0f, 16.0f), Height / 100.0f), WarriorKingsPaint::HillBand(Seed));
	}

	// Ground strokes inside the walls, kept off the straight streets and the gate road.
	for (int32 Index = 0; Index < 180; ++Index)
	{
		const int32 Seed = 5000 + Index;
		const float X = WarriorKingsPaint::HashRange(Seed, -4600.0f, 4600.0f);
		const float Y = WarriorKingsPaint::HashRange(Seed + 1, -4600.0f, 4600.0f);
		if (FMath::Abs(X) < 520.0f || FMath::Abs(Y - 200.0f) < 420.0f)
		{
			continue;
		}
		const FVector Location = Origin + FVector(X, Y, 8.0f);
		const FRotator Rotation(0.0f, WarriorKingsPaint::HashRange(Seed + 2, 0.0f, 180.0f), 0.0f);
		SpawnStroke(Location, Rotation, WarriorKingsPaint::HashRange(Seed + 3, 180.0f, 420.0f), WarriorKingsPaint::HashRange(Seed + 4, 40.0f, 90.0f), 10.0f, WarriorKingsPaint::GroundStroke(Seed));
	}

	// Fields outside the moat.
	for (int32 Index = 0; Index < 160; ++Index)
	{
		const int32 Seed = 7000 + Index;
		const float Angle = WarriorKingsPaint::HashRange(Seed, 0.0f, 2.0f * PI);
		const float Radius = WarriorKingsPaint::HashRange(Seed + 1, 7200.0f, 12000.0f);
		const FVector Location = Origin + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 8.0f);
		const FRotator Rotation(0.0f, WarriorKingsPaint::HashRange(Seed + 2, 0.0f, 180.0f), 0.0f);
		SpawnStroke(Location, Rotation, WarriorKingsPaint::HashRange(Seed + 3, 260.0f, 620.0f), WarriorKingsPaint::HashRange(Seed + 4, 50.0f, 110.0f), 12.0f, WarriorKingsPaint::GroundStroke(Seed + 9));
	}

	// Trees around the city, kept off the south approach so the gate stays readable.
	for (int32 Tree = 0; Tree < 10; ++Tree)
	{
		const int32 Seed = 9000 + Tree * 20;
		float Angle = WarriorKingsPaint::HashRange(Seed, 0.0f, 2.0f * PI);
		// Keep the south gate approach open. In this layout, south is negative Y.
		if (FMath::Sin(Angle) < -0.55f)
		{
			Angle += 1.2f;
		}
		const float Radius = WarriorKingsPaint::HashRange(Seed + 1, 7600.0f, 9800.0f);
		const FVector Base = Origin + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 0.0f);
		AddBatchedMesh(StrokeMesh, Base + FVector(0.0f, 0.0f, 220.0f), FRotator::ZeroRotator, FVector(0.7f, 0.7f, 4.4f), FLinearColor(0.28f, 0.14f, 0.06f));
		for (int32 Leaf = 0; Leaf < 14; ++Leaf)
		{
			const int32 LeafSeed = Seed + 2 + Leaf;
			const FVector Offset(
				WarriorKingsPaint::HashRange(LeafSeed, -220.0f, 220.0f),
				WarriorKingsPaint::HashRange(LeafSeed + 1, -220.0f, 220.0f),
				WarriorKingsPaint::HashRange(LeafSeed + 2, 280.0f, 620.0f));
			SpawnStroke(Base + Offset, FRotator(WarriorKingsPaint::HashRange(LeafSeed + 3, -20.0f, 20.0f), WarriorKingsPaint::HashRange(LeafSeed + 4, 0.0f, 180.0f), 0.0f), WarriorKingsPaint::HashRange(LeafSeed + 5, 140.0f, 280.0f), 50.0f, 40.0f, WarriorKingsPaint::LeafStroke(LeafSeed));
		}
	}
}

void UWarriorKingsCity::BuildMaskMood()
{
	MaskMoodActors.Reset();
	if (World == nullptr || StrokeMesh == nullptr)
	{
		return;
	}

	for (int32 Index = 0; Index < 18; ++Index)
	{
		AActor* Stroke = SpawnMesh(StrokeMesh, Origin, FRotator::ZeroRotator, FVector(1.6f, 0.18f, 0.12f), WarriorKingsPaint::MaskSwirl(Index, false), false);
		if (Stroke != nullptr)
		{
			Stroke->SetActorHiddenInGame(true);
			MaskMoodActors.Add(Stroke);
		}
	}
}

void UWarriorKingsCity::UpdateMaskMood(const FVector& Around, bool bShow, bool bIdia)
{
	if (bShow == bMaskMoodVisible && bIdia == bMaskMoodIdia && bShow)
	{
		// Keep the ring with the player while the power is held, without spinning it.
		for (int32 Index = 0; Index < MaskMoodActors.Num(); ++Index)
		{
			if (AActor* Stroke = MaskMoodActors[Index])
			{
				const float Angle = (static_cast<float>(Index) / static_cast<float>(MaskMoodActors.Num())) * 2.0f * PI;
				const float Radius = 160.0f + static_cast<float>(Index % 3) * 28.0f;
				Stroke->SetActorLocation(Around + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 40.0f + static_cast<float>(Index % 4) * 18.0f));
			}
		}
		return;
	}

	bMaskMoodVisible = bShow;
	bMaskMoodIdia = bIdia;
	for (int32 Index = 0; Index < MaskMoodActors.Num(); ++Index)
	{
		AActor* Stroke = MaskMoodActors[Index];
		if (Stroke == nullptr)
		{
			continue;
		}

		Stroke->SetActorHiddenInGame(!bShow);
		if (!bShow)
		{
			continue;
		}

		const float Angle = (static_cast<float>(Index) / static_cast<float>(MaskMoodActors.Num())) * 2.0f * PI + (bIdia ? 0.35f : 0.0f);
		const float Radius = 160.0f + static_cast<float>(Index % 3) * 28.0f;
		Stroke->SetActorLocation(Around + FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 40.0f + static_cast<float>(Index % 4) * 18.0f));
		Stroke->SetActorRotation(FRotator(0.0f, FMath::RadiansToDegrees(Angle) + 90.0f, bIdia ? 18.0f : 8.0f));

		if (UStaticMeshComponent* Component = Stroke->FindComponentByClass<UStaticMeshComponent>())
		{
			if (UMaterialInstanceDynamic* Mid = Cast<UMaterialInstanceDynamic>(Component->GetMaterial(0)))
			{
				const FLinearColor Color = WarriorKingsPaint::MaskSwirl(Index + (bIdia ? 40 : 0), bIdia);
				Mid->SetVectorParameterValue(TEXT("Color"), Color);
				Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			}
		}
	}
}

void UWarriorKingsCity::SpawnLabel(const FString& Text, const FVector& Location, const FColor& Color)
{
	if (World == nullptr)
	{
		return;
	}

	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	ATextRenderActor* Label = World->SpawnActor<ATextRenderActor>(Location, FRotator(0.0f, 180.0f, 0.0f), Params);
	if (Label == nullptr || Label->GetTextRender() == nullptr)
	{
		return;
	}

	Label->GetTextRender()->SetText(FText::FromString(Text));
	Label->GetTextRender()->SetWorldSize(140.0f);
	Label->GetTextRender()->SetTextRenderColor(Color);
	Label->GetTextRender()->SetHorizontalAlignment(EHTA_Center);
	SpawnedActors.Add(Label);
}

void UWarriorKingsCity::SpawnLighting()
{
	if (World == nullptr)
	{
		return;
	}

	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

	if (ADirectionalLight* Sun = World->SpawnActor<ADirectionalLight>(Origin + FVector(0.0f, 0.0f, 4000.0f), FRotator(-42.0f, -30.0f, 0.0f), Params))
	{
		if (ULightComponent* LightComponent = Sun->GetLightComponent())
		{
			LightComponent->SetMobility(EComponentMobility::Movable);
			LightComponent->SetIntensity(11.0f);
			LightComponent->SetLightColor(FLinearColor(1.0f, 0.72f, 0.42f));
		}
		SpawnedActors.Add(Sun);
	}

	if (ASkyLight* Sky = World->SpawnActor<ASkyLight>(Origin + FVector(0.0f, 0.0f, 2000.0f), FRotator::ZeroRotator, Params))
	{
		if (USkyLightComponent* SkyComponent = Sky->GetLightComponent())
		{
			SkyComponent->SetMobility(EComponentMobility::Movable);
			SkyComponent->SetIntensity(1.8f);
			SkyComponent->bRealTimeCapture = true;
			SkyComponent->RecaptureSky();
		}
		SpawnedActors.Add(Sky);
	}

	if (AExponentialHeightFog* Fog = World->SpawnActor<AExponentialHeightFog>(Origin, FRotator::ZeroRotator, Params))
	{
		if (UExponentialHeightFogComponent* FogComponent = Fog->GetComponent())
		{
			FogComponent->SetFogDensity(0.018f);
			FogComponent->SetFogInscatteringColor(FLinearColor(0.78f, 0.32f, 0.16f));
		}
		SpawnedActors.Add(Fog);
	}

	if (APostProcessVolume* Post = World->SpawnActor<APostProcessVolume>(Origin, FRotator::ZeroRotator, Params))
	{
		Post->bUnbound = true;
		Post->Settings.bOverride_ColorSaturation = true;
		Post->Settings.ColorSaturation = FVector4(1.28f, 1.18f, 1.12f, 1.0f);
		Post->Settings.bOverride_ColorContrast = true;
		Post->Settings.ColorContrast = FVector4(1.16f, 1.12f, 1.08f, 1.0f);
		Post->Settings.bOverride_AutoExposureBias = true;
		Post->Settings.AutoExposureBias = 0.4f;
		SpawnedActors.Add(Post);
	}
}

UMaterialInterface* UWarriorKingsCity::GetBaseMaterial() const
{
	return LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
}
