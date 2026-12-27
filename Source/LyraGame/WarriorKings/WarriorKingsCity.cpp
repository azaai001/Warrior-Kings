// Runtime blockout of Benin City for the invasion slice.

#include "WarriorKings/WarriorKingsCity.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/LightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TextRenderActor.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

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
	if (Cube == nullptr)
	{
		return;
	}

	const FLinearColor Earth(0.45f, 0.22f, 0.12f);
	const FLinearColor Wall(0.52f, 0.24f, 0.13f);
	const FLinearColor Street(0.62f, 0.42f, 0.28f);
	const FLinearColor House(0.58f, 0.32f, 0.18f);
	const FLinearColor Moat(0.08f, 0.28f, 0.24f);
	const FLinearColor Palace(0.42f, 0.16f, 0.10f);
	const FLinearColor Bronze(0.55f, 0.38f, 0.16f);
	const FLinearColor Coral(0.72f, 0.22f, 0.16f);

	// Ground and the straight main streets.
	SpawnMesh(Cube, Origin + FVector(0.0f, 0.0f, -50.0f), FRotator::ZeroRotator, FVector(180.0f, 180.0f, 1.0f), Earth, true);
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

	SpawnLabel(TEXT("South Gate"), Origin + FVector(0.0f, -4700.0f, 1100.0f), FColor(230, 190, 120));
	SpawnLabel(TEXT("Palace of the Oba"), Origin + FVector(0.0f, 3400.0f, 1100.0f), FColor(240, 210, 150));
	SpawnLabel(TEXT("Benin City"), Origin + FVector(0.0f, -200.0f, 900.0f), FColor(220, 170, 110));

	SpawnLighting();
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
			LightComponent->SetIntensity(8.0f);
			LightComponent->SetLightColor(FLinearColor(1.0f, 0.86f, 0.7f));
		}
		SpawnedActors.Add(Sun);
	}

	if (ASkyLight* Sky = World->SpawnActor<ASkyLight>(Origin + FVector(0.0f, 0.0f, 2000.0f), FRotator::ZeroRotator, Params))
	{
		if (USkyLightComponent* SkyComponent = Sky->GetLightComponent())
		{
			SkyComponent->SetMobility(EComponentMobility::Movable);
			SkyComponent->SetIntensity(1.4f);
			SkyComponent->bRealTimeCapture = true;
			SkyComponent->RecaptureSky();
		}
		SpawnedActors.Add(Sky);
	}

	if (AExponentialHeightFog* Fog = World->SpawnActor<AExponentialHeightFog>(Origin, FRotator::ZeroRotator, Params))
	{
		if (UExponentialHeightFogComponent* FogComponent = Fog->GetComponent())
		{
			FogComponent->SetFogDensity(0.015f);
			FogComponent->SetFogInscatteringColor(FLinearColor(0.72f, 0.5f, 0.32f));
		}
		SpawnedActors.Add(Fog);
	}
}

UMaterialInterface* UWarriorKingsCity::GetBaseMaterial() const
{
	return LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
}
